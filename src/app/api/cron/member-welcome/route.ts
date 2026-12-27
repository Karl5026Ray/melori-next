import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getResend, MELORI_FROM, MELORI_REPLY_TO } from "@/lib/email";
import { unsubscribeUrl } from "@/lib/notify-tokens";
import {
  MEMBER_WELCOME_SUBJECT,
  memberWelcomeHtml,
  memberWelcomeText,
} from "@/lib/memberWelcome";

// "Welcome home" email (Karl, 27 Dec 2026): each new member is told once, about
// ten minutes after sign-up, that they have a page and how to dress it up.
//
// Same shape as creator-welcome: a sweep instead of a hook, because accounts
// are created by email, Google, Apple and the native app. A row in
// member_welcome_sent (migration 123) is written only after Resend accepts the
// email, and the idempotency key stops a double send if two runs overlap.
//
// Auth mirrors the other crons: shared CRON_SECRET via x-cron-secret or
// Authorization: Bearer.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BATCH = 20;
const ORIGIN = "https://melorimusic.org";

type Pending = {
  user_id: string;
  email: string;
  display_name: string | null;
  username: string | null;
};

async function handle(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 503 });
  const provided =
    req.headers.get("x-cron-secret") ?? req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (provided !== secret) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const resend = getResend();
  if (!resend) return NextResponse.json({ error: "RESEND_API_KEY not configured" }, { status: 503 });

  const db = getSupabaseAdmin();
  const { data, error } = await db.rpc("member_welcome_pending", { p_limit: BATCH });
  if (error) {
    // Migration 123 not applied yet: do nothing rather than email everyone.
    console.error("member-welcome: pending list unavailable", error.message);
    return NextResponse.json({ error: "ledger unavailable" }, { status: 503 });
  }

  const todo = (data ?? []) as Pending[];
  let sent = 0;
  let failed = 0;
  for (const m of todo) {
    try {
      const unsub = unsubscribeUrl(ORIGIN, m.user_id);
      const msg = { displayName: m.display_name, username: m.username, unsubscribeUrl: unsub };
      const { data: mail, error: sendErr } = await resend.emails.send(
        {
          from: MELORI_FROM,
          to: [m.email],
          replyTo: MELORI_REPLY_TO,
          subject: MEMBER_WELCOME_SUBJECT,
          html: memberWelcomeHtml(msg),
          text: memberWelcomeText(msg),
          headers: {
            "List-Unsubscribe": `<${unsub}>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          },
        },
        { idempotencyKey: `member-welcome-${m.user_id}` },
      );
      if (sendErr) throw new Error(sendErr.message);
      const { error: ledgerErr } = await db
        .from("member_welcome_sent")
        .insert({ user_id: m.user_id, email_id: mail?.id ?? null });
      if (ledgerErr) console.error("member-welcome: ledger write failed", m.user_id, ledgerErr.message);
      sent += 1;
    } catch (e) {
      failed += 1;
      console.error("member-welcome: send failed", m.user_id, e instanceof Error ? e.message : e);
    }
  }
  return NextResponse.json({ checked: todo.length, sent, failed });
}

export const GET = handle;
export const POST = handle;
