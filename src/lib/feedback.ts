// src/lib/feedback.ts
//
// Feedback + star ratings (Karl, 2026-12-03). Pure helpers shared by the
// /feedback page, the /karlray "Help us improve" form, POST /api/feedback and
// /admin/feedback, so they can be tested without a browser or a database.
// Table: public.feedback (supabase/migrations/109_feedback_ratings.sql).

export const FEEDBACK_MAX_COMMENT = 2000;
export const FEEDBACK_STATUSES = ["new", "read", "archived"] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];
export type FeedbackPlatform = "web" | "android" | "ios";

export interface FeedbackInput {
  rating: number | null;
  comment: string | null;
  name: string | null;
  email: string | null;
  platform: FeedbackPlatform;
  page: string | null;
  source: string;
}

// Throwaway inboxes, kept from the original /api/feedback (anti-spam).
const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com", "guerrillamail.com", "10minutemail.com", "tempmail.com",
  "temp-mail.org", "throwaway.email", "yopmail.com", "trashmail.com",
  "getnada.com", "dispostable.com", "maildrop.cc", "sharklasers.com",
  "fakeinbox.com", "mailnesia.com", "tempinbox.com", "spam4.me",
]);
const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

/**
 * Validate a raw request body. Needs a star rating, a comment, or both.
 * Accepts `comment` (the /karlray form) or `message` (older clients).
 */
export function validateFeedback(
  body: unknown,
): { ok: true; value: FeedbackInput } | { ok: false; error: string } {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;

  let rating: number | null = null;
  if (b.rating !== undefined && b.rating !== null && b.rating !== "") {
    const n = Number(b.rating);
    if (!Number.isInteger(n) || n < 1 || n > 5) return { ok: false, error: "Pick 1 to 5 stars." };
    rating = n;
  }

  const rawComment = String(b.comment ?? b.message ?? "").trim();
  if (rawComment.length > FEEDBACK_MAX_COMMENT) {
    return { ok: false, error: `Please keep it under ${FEEDBACK_MAX_COMMENT} characters.` };
  }
  if ((rawComment.match(/https?:\/\//gi) ?? []).length > 2) {
    return { ok: false, error: "Too many links in your comment." };
  }
  const comment = rawComment || null;

  if (rating === null && comment === null) {
    return { ok: false, error: "Tap a star rating or write a comment." };
  }

  const rawName = String(b.name ?? "").trim();
  if (rawName.length > 100) return { ok: false, error: "That name is too long." };
  const name = rawName || null;

  let email: string | null = null;
  const rawEmail = String(b.email ?? "").trim().toLowerCase();
  if (rawEmail) {
    if (rawEmail.length > 254 || !EMAIL_RE.test(rawEmail)) {
      return { ok: false, error: "Please enter a valid email address." };
    }
    if (DISPOSABLE_DOMAINS.has(rawEmail.split("@")[1] ?? "")) {
      return { ok: false, error: "Please use a permanent email address." };
    }
    email = rawEmail;
  }

  const platform: FeedbackPlatform =
    b.platform === "android" || b.platform === "ios" ? b.platform : "web";

  const page = typeof b.page === "string" && b.page.startsWith("/") ? b.page.slice(0, 200) : null;

  const source =
    typeof b.source === "string" && /^[a-z0-9_]{1,40}$/.test(b.source) ? b.source : "feedback_page";

  return { ok: true, value: { rating, comment, name, email, platform, page, source } };
}

/** "★★★★☆" for the admin list and the notification email. */
export function stars(rating: number | null): string {
  if (!rating) return "No rating";
  return "★".repeat(rating) + "☆".repeat(5 - rating);
}

/** Average rating and counts for the admin header. */
export function summarize(rows: { rating: number | null; status: FeedbackStatus }[]): {
  total: number;
  unread: number;
  rated: number;
  average: number | null;
} {
  const rated = rows.filter((r) => r.rating != null);
  const sum = rated.reduce((s, r) => s + (r.rating ?? 0), 0);
  return {
    total: rows.length,
    unread: rows.filter((r) => r.status === "new").length,
    rated: rated.length,
    average: rated.length ? Math.round((sum / rated.length) * 10) / 10 : null,
  };
}

function escapeHtml(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}

/** Email to the admin inbox when feedback arrives. */
export function feedbackNotifyEmail(f: FeedbackInput & { username: string | null }): {
  subject: string;
  html: string;
  text: string;
} {
  const who = f.username ? `@${f.username}` : f.name ?? f.email ?? "Anonymous";
  const subject = `New Melori feedback: ${stars(f.rating)} from ${who}`;
  const lines = [
    `Rating: ${stars(f.rating)}`,
    `From: ${who}${f.email ? ` <${f.email}>` : ""}`,
    `Platform: ${f.platform}${f.page ? ` (sent from ${f.page})` : ""}`,
    "",
    f.comment ?? "(no comment)",
    "",
    "All feedback: https://melorimusic.org/admin/feedback",
  ];
  const html = `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.5">${lines
    .map((l) => (l ? `<p style="margin:0 0 6px">${escapeHtml(l)}</p>` : "<br>"))
    .join("")}</div>`;
  return { subject, html, text: lines.join("\n") };
}
