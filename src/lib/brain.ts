// src/lib/brain.ts
//
// Melori Brain (Karl, 18 Dec 2026): checked facts about Melori that answer
// questions without a paid AI. Pure helpers shared by /ask, POST /api/ask,
// /admin/brain and /api/admin/brain, so they can be tested without a browser
// or a database. Tables and functions: supabase/migrations/120_melori_brain.sql.

export const BRAIN_KINDS = ["artist", "release", "song", "event", "service", "platform", "faq"] as const;
export type BrainKind = (typeof BRAIN_KINDS)[number];

export const BRAIN_STATUSES = ["verified", "pending", "stale", "retired", "hidden"] as const;
export type BrainStatus = (typeof BRAIN_STATUSES)[number];

export const QUESTION_MIN = 2;
export const QUESTION_MAX = 200;

export interface BrainFact {
  id: string;
  kind: BrainKind;
  title: string;
  subject: string | null;
  body: string;
  url: string | null;
  source_label: string;
  last_checked_at: string | null;
  score?: number;
}

/** Validate a visitor's question. Trims, collapses spaces, caps length. */
export function validateQuestion(
  raw: unknown,
): { ok: true; value: string } | { ok: false; error: string } {
  const q = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (q.length < QUESTION_MIN) return { ok: false, error: "Type a question first." };
  if (q.length > QUESTION_MAX) return { ok: false, error: `Keep it under ${QUESTION_MAX} characters.` };
  if ((q.match(/https?:\/\//gi) ?? []).length > 0) return { ok: false, error: "Please ask without links." };
  return { ok: true, value: q };
}

/**
 * The same song often exists twice (an older release and a Studio upload).
 * Keep the best-scored copy of each title+subject pair, in order.
 */
export function dedupeFacts<T extends Pick<BrainFact, "title" | "subject">>(facts: T[], max = 3): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const f of facts) {
    const key = `${f.title.trim().toLowerCase()}|${(f.subject ?? "").trim().toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(f);
    if (out.length >= max) break;
  }
  return out;
}

/** Only internal paths are ever turned into links. */
export function safeFactUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  return /^\/[A-Za-z0-9/_.~%-]*$/.test(url) && !url.startsWith("//") ? url : null;
}

const KIND_LABELS: Record<BrainKind, string> = {
  artist: "Artist",
  release: "Album / single",
  song: "Song",
  event: "Event",
  service: "Service",
  platform: "About Melori",
  faq: "Good to know",
};
export function kindLabel(kind: string): string {
  return (KIND_LABELS as Record<string, string>)[kind] ?? "Fact";
}

/** "Checked Dec 18, 2026" for the answer card. */
export function checkedLabel(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `Checked ${d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago" })}`;
}

export interface ManualFactInput {
  kind: BrainKind;
  title: string;
  subject: string | null;
  body: string;
  url: string | null;
  source_label: string;
}

/** Validate a fact Karl types on /admin/brain. */
export function validateManualFact(
  body: unknown,
): { ok: true; value: ManualFactInput } | { ok: false; error: string } {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const kind = String(b.kind ?? "faq") as BrainKind;
  if (!BRAIN_KINDS.includes(kind)) return { ok: false, error: "Pick a type." };
  const title = String(b.title ?? "").trim();
  if (!title || title.length > 200) return { ok: false, error: "Give it a short title (up to 200 characters)." };
  const text = String(b.body ?? "").trim();
  if (!text || text.length > 2000) return { ok: false, error: "Write the fact (up to 2000 characters)." };
  const subject = String(b.subject ?? "").trim().slice(0, 200) || null;
  const rawUrl = String(b.url ?? "").trim();
  const url = rawUrl ? safeFactUrl(rawUrl) : null;
  if (rawUrl && !url) return { ok: false, error: "Link must be a Melori path like /artists/karl-ray." };
  const source_label = String(b.source_label ?? "").trim().slice(0, 200) || "Karl Ray, founder";
  return { ok: true, value: { kind, title, subject, body: text, url, source_label } };
}
