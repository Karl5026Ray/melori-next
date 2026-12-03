import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { getRequestMembership } from "@/lib/membership-server";
import { getResend, MELORI_FROM, MELORI_REPLY_TO } from "@/lib/email";
import { feedbackNotifyEmail, validateFeedback } from "@/lib/feedback";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/feedback — star rating and/or comment from /feedback (the in-app
// feedback page) and the "Help us improve" form on /karlray.
//
// PUBLIC ON PURPOSE (no auth): Android beta testers are often not signed in on
// the web. If the caller IS signed in (bearer token), the row is linked to
// their user id. public.feedback is service-role only (migrations 006, 109).
// Validation and anti-spam live in src/lib/feedback.ts. The admin email is
// best effort: a Resend failure is logged, never returned.

export async function POST(req: NextRequest) {
  // Anonymous form — IP-throttle so bots can't stuff the table.
  const rl = rateLimit(`feedback:${clientIp(req)}`, 3, 1 / 60);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many submissions. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": Math.ceil(rl.retryAfterMs / 1000).toString() } },
    );
  }

  const body = await req.json().catch(() => ({}));

  // Honeypot: real users never fill this hidden field. Bots often do.
  if (body && typeof body.company === "string" && body.company.trim() !== "") {
    return NextResponse.json({ ok: true });
  }

  const parsed = validateFeedback(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const input = parsed.value;

  const membership = await getRequestMembership(req).catch(() => null);
  const userId = membership?.userId ?? null;

  const supabase = getSupabaseAdmin();
  let username: string | null = null;
  if (userId) {
    const { data } = await supabase.from("profiles").select("username").eq("id", userId).maybeSingle();
    username = (data as { username?: string | null } | null)?.username ?? null;
  }

  try {
    const { error } = await supabase.from("feedback").insert({
      name: input.name,
      email: input.email,
      comment: input.comment,
      rating: input.rating,
      platform: input.platform,
      page: input.page,
      source: input.source,
      user_id: userId,
      user_agent: req.headers.get("user-agent")?.slice(0, 500) ?? null,
    });
    if (error) {
      console.error("Feedback insert error:", error);
      return NextResponse.json({ error: "Could not send your feedback. Please try again." }, { status: 500 });
    }
  } catch (err) {
    console.error("Feedback route error:", err);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }

  const resend = getResend();
  if (resend) {
    const mail = feedbackNotifyEmail({ ...input, username });
    try {
      const r = await resend.emails.send({
        from: MELORI_FROM,
        to: [MELORI_REPLY_TO],
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        ...(input.email ? { replyTo: input.email } : {}),
      });
      if (r.error) console.error("feedback email failed:", r.error);
    } catch (err) {
      console.error("feedback email failed:", err);
    }
  }

  return NextResponse.json({ ok: true });
}
