import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getResend, MELORI_FROM, MELORI_REPLY_TO } from "@/lib/email";
import { creatorWelcomeHtml, creatorWelcomeSubject, creatorWelcomeText } from "@/lib/creatorKit";

// Creator kit welcome (Karl, 8 Dec 2026): every newly published artist gets a
// QR code and a welcome email once. Artist pages are created in several places
// (welcome/complete, the studio trigger in migration 110, admin tools), so a
// sweep catches all of them instead of hooking each one.
//
// Idempotency: a row in creator_welcome_sent (migration 112) is written only
// after Resend accepts the email; a failed send is retried next run. Resend's
// idempotency key stops a double send if two runs overlap.
//
// Auth mirrors the other crons: shared CRON_SECRET via x-cron-secret or
// Authorization: Bearer.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BATCH = 20;

async function handle(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 503 });
  const provided =
    req.headers.get("x-cron-secret") ?? req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (provided !== secret) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const resend = getResend();
  if (!resend) return NextResponse.json({ error: "RESEND_API_KEY not configured" }, { status: 503 });

  const db = getSupabaseAdmin();
  const { data: sent, error: sentErr } = await db.from("creator_welcome_sent").select("artist_id");
  if (sentErr) {
    // Migration 112 not applied yet: do nothing rather than email everyone.
    console.error("creator-welcome: ledger unavailable", sentErr.message);
    return NextResponse.json({ error: "ledger unavailable" }, { status: 503 });
  }
  const done = new Set((sent ?? []).map((r) => (r as { artist_id: number }).artist_id));

  const { data: artists, error } = await db
    .from("artists")
    .select("id, name, slug, profile_id")
    .eq("is_published", true)
    .not("profile_id", "is", null)
    .order("id", { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const todo = (artists ?? [])
    .map((a) => a as { id: number; name: string; slug: string; profile_id: string })
    .filter((a) => !done.has(a.id))
    .slice(0, BATCH);

  const results: { artist: number; ok: boolean; reason?: string }[] = [];
  for (const a of todo) {
    try {
      const { data: user } = await db.auth.admin.getUserById(a.profile_id);
      const to = user?.user?.email;
      if (!to) {
        results.push({ artist: a.id, ok: false, reason: "no email" });
        continue;
      }
      const msg = { name: a.name, artistId: a.id, slug: a.slug };
      const { data, error: sendErr } = await resend.emails.send(
        {
          from: MELORI_FROM,
          to: [to],
          replyTo: MELORI_REPLY_TO,
          subject: creatorWelcomeSubject(a.name),
          html: creatorWelcomeHtml(msg),
          text: creatorWelcomeText(msg),
        },
        { idempotencyKey: `creator-welcome-${a.id}` },
      );
      if (sendErr) throw new Error(sendErr.message);
      await db.from("creator_welcome_sent").insert({ artist_id: a.id, email_id: data?.id ?? null });
      results.push({ artist: a.id, ok: true });
    } catch (e) {
      console.error("creator-welcome: send failed", a.id, e instanceof Error ? e.message : e);
      results.push({ artist: a.id, ok: false, reason: "send failed" });
    }
  }
  return NextResponse.json({ checked: todo.length, results });
}

export const GET = handle;
export const POST = handle;
