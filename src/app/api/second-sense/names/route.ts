import { NextRequest, NextResponse } from "next/server";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { SEARCH_LIMIT, summarizeNames, validateName } from "@/lib/secondSenseNames";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/second-sense/names?q=Portrait
//
// PUBLIC ON PURPOSE: Second Sense works without an account. Sends only the song
// NAME to Apple's free public song search (no key, no cost) and returns a short
// list, so artists see who has the name without leaving the app. Runs here, not
// in the browser: Apple can answer iPhones with a redirect into its own app.
// Answers are cached for a day because Apple limits how often we may ask.
export async function GET(req: NextRequest) {
  const rl = rateLimit(`second-sense-names:${clientIp(req)}`, 8, 1 / 6);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Slow down a little and try again." },
      { status: 429, headers: { "Retry-After": Math.ceil(rl.retryAfterMs / 1000).toString() } },
    );
  }
  const name = validateName(req.nextUrl.searchParams.get("q"));
  if (!name) return NextResponse.json({ error: "Type a song name first." }, { status: 400 });

  const url = `https://itunes.apple.com/search?${new URLSearchParams({
    term: name, media: "music", entity: "song", attribute: "songTerm", country: "US", limit: String(SEARCH_LIMIT),
  })}`;
  try {
    const res = await fetch(url, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`Apple search answered ${res.status}`);
    const data = await res.json();
    return NextResponse.json(summarizeNames(name, data?.results));
  } catch (err) {
    console.error("second-sense names lookup failed:", err);
    return NextResponse.json({ error: "The name search is not answering right now. Try again in a minute." }, { status: 502 });
  }
}
