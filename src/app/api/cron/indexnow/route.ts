import { NextRequest, NextResponse } from "next/server";
import sitemap from "@/app/sitemap";
import { INDEXNOW_ENDPOINT, buildIndexNowPayload } from "@/lib/indexNow";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// GET/POST /api/cron/indexnow
//
// Daily: submits every sitemap URL to IndexNow so Bing (Copilot, Alexa web
// answers) picks up new artists, releases and books without waiting for a
// crawl. Submitting unchanged URLs once a day is within the protocol's intent
// and costs nothing.
//
// Only production submits: on a preview the sitemap holds preview URLs, which
// buildIndexNowPayload drops, so the run reports "nothing to send".
//
// Auth: same shared secret as the other crons —
// `x-cron-secret: $CRON_SECRET` or `Authorization: Bearer $CRON_SECRET`.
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

  const entries = await sitemap();
  const payload = buildIndexNowPayload(entries.map((e) => e.url));
  if (!payload) return NextResponse.json({ ok: true, submitted: 0, note: "nothing to send" });

  const res = await fetch(INDEXNOW_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(payload),
  });
  // 200 = received, 202 = accepted pending key check. Anything else is a real
  // failure worth seeing in the cron log.
  const ok = res.status === 200 || res.status === 202;
  return NextResponse.json(
    { ok, status: res.status, submitted: payload.urlList.length },
    { status: ok ? 200 : 502 },
  );
}

export const GET = handle;
export const POST = handle;
