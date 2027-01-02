import { NextRequest, NextResponse } from "next/server";
import {
  GRACE_FEED_URL,
  GRACE_SHORTS_URL,
  parseGraceFeed,
  parseGraceShortsPage,
  queueDaily,
  type GraceEpisode,
} from "@/lib/grace";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function read(url: string, parse: (body: string) => GraceEpisode[]): Promise<GraceEpisode[]> {
  try {
    const res = await fetch(url, {
      cache: "no-store",
      headers: { "Accept-Language": "en-US,en" },
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok ? parse(await res.text()) : [];
  } catch {
    return [];
  }
}

// GET/POST /api/cron/grace-episodes
//
// Daily: looks at the Taste & Grace channel (its public feed, or its Shorts page
// when the feed is down) and queues any dish
// Melori doesn't have yet, one per day after the last one queued. The page
// itself needs no job: an episode shows once its goes_live_at has passed.
//
// Auth: same shared secret as the other crons.
async function handle(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 503 });
  }
  const provided =
    req.headers.get("x-cron-secret") ?? req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (provided !== secret) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  let feed = await read(GRACE_FEED_URL, parseGraceFeed);
  if (!feed.length) feed = await read(GRACE_SHORTS_URL, parseGraceShortsPage);
  // The channel has dozens of dishes, so none at all means YouTube didn't
  // answer properly. Fail loudly; tomorrow's run picks up whatever was missed.
  if (!feed.length) {
    return NextResponse.json({ error: "channel unavailable" }, { status: 502 });
  }

  const db = getSupabaseAdmin();
  const { data: have, error } = await db
    .from("grace_episodes")
    .select("dish, youtube_id, goes_live_at")
    .order("goes_live_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Matched on both: a re-upload of a dish already here is not a new dish.
  const dishes = new Set(have.map((h) => h.dish));
  const ids = new Set(have.map((h) => h.youtube_id));
  const fresh = feed.filter((e) => !dishes.has(e.dish) && !ids.has(e.youtube_id));
  const rows = queueDaily(fresh, have[0]?.goes_live_at ?? null, new Date());
  if (rows.length) {
    const { error: insertError } = await db.from("grace_episodes").insert(rows);
    if (insertError) return NextResponse.json({ error: insertError.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, seen: feed.length, queued: rows.map((r) => r.dish) });
}

export const GET = handle;
export const POST = handle;
