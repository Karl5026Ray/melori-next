import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { getResend, MELORI_FROM, MELORI_REPLY_TO } from "@/lib/email";
import { giftById, validateGiftSignup } from "@/lib/gifts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/gift: join Karl's email list and get a free PDF (src/lib/gifts.ts).
//
// PUBLIC ON PURPOSE: readers arrive from Google and Facebook with no account.
// The row goes into public.contact_signups through upsert_contact_signup(), the
// same idempotent merge /api/contact-signup uses, with consent_email = true
// (the form says plainly that joining means emails about new books) and
// source "gift:<id>". The admin email blast already sends to that list.
//
// The download link is returned to the page as well as emailed, so a slow or
// failed email never costs the reader their gift.

const SITE = "https://melorimusic.org";

export async function POST(req: NextRequest) {
  const rl = rateLimit(`gift:${clientIp(req)}`, 5, 1 / 60);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many tries from this location. Please wait a minute." },
      { status: 429, headers: { "Retry-After": Math.ceil(rl.retryAfterMs / 1000).toString() } },
    );
  }

  const body = await req.json().catch(() => ({}));
  if (body && typeof body.company === "string" && body.company.trim() !== "") {
    return NextResponse.json({ ok: true }); // honeypot
  }

  const parsed = validateGiftSignup(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const { email, firstName, giftId } = parsed.value;
  const gift = giftById(giftId)!;

  try {
    const { error } = await getSupabaseAdmin().rpc("upsert_contact_signup", {
      p_email: email,
      p_name: firstName || null,
      p_phone: null,
      p_consent: true,
      p_source: `gift:${gift.id}`,
      p_consent_sms: false,
    });
    if (error) throw error;
  } catch (err) {
    console.error("gift signup write error:", err);
    return NextResponse.json({ error: "Could not save your email. Please try again." }, { status: 500 });
  }

  await sendGiftEmail(email, firstName, gift.title, `${SITE}${gift.file}`);
  return NextResponse.json({ ok: true, download: gift.file });
}

// Best effort: a Resend failure is logged, never shown to the reader.
async function sendGiftEmail(email: string, firstName: string, title: string, link: string) {
  const resend = getResend();
  if (!resend) {
    console.warn("gift: RESEND_API_KEY not set, skipping email");
    return;
  }
  const hi = firstName ? `Hi ${firstName},` : "Hi,";
  const text = [
    hi,
    "",
    `Here's your free gift: ${title}.`,
    `Download it here: ${link}`,
    "",
    `All of my books, for kids, teens and grown readers: ${SITE}/books`,
    "",
    "Thank you for reading.",
    "— Karl Ray",
    "",
    "You're getting this because you asked for a free gift on melorimusic.org. I'll email now and then about new books. Reply STOP to unsubscribe.",
  ].join("\n");
  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a;">
<p style="font-size:15px;line-height:1.6;">${escapeHtml(hi)}</p>
<p style="font-size:15px;line-height:1.6;">Here's your free gift: <strong>${escapeHtml(title)}</strong>.</p>
<p style="margin:20px 0;"><a href="${link}" style="display:inline-block;background:#ff8c00;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 24px;border-radius:9999px;">Download your gift</a></p>
<p style="font-size:15px;line-height:1.6;">All of my books, for kids, teens and grown readers: <a href="${SITE}/books">melorimusic.org/books</a></p>
<p style="font-size:15px;line-height:1.6;">Thank you for reading.<br/>— Karl Ray</p>
<p style="margin-top:24px;color:#888;font-size:12px;">You're getting this because you asked for a free gift on melorimusic.org. I'll email now and then about new books. Reply STOP to unsubscribe.</p>
</div>`;
  try {
    const result = await resend.emails.send({
      from: MELORI_FROM,
      to: [email],
      replyTo: MELORI_REPLY_TO,
      subject: `Your free gift: ${title}`,
      html,
      text,
    });
    if (result.error) console.error("gift email failed:", result.error);
  } catch (err) {
    console.error("gift email failed:", err);
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
