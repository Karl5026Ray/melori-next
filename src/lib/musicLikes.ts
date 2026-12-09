// ♪ likes on music (Karl, 8 Dec 2026): "a space to show if you like a song or
// album... a music symbol would be perfect, with a number next to it."
//
// Pure helpers shared by the server, the API route and the client button, so
// the key format and the count display are defined in exactly one place.
//
// A like key is `${kind}:${id}` — deliberately the same string as
// CatalogItem.key (src/lib/catalog.ts), so a catalog card needs no mapping to
// find its own count.

export const LIKE_KINDS = ["release", "studio_album", "studio_track"] as const;
export type LikeKind = (typeof LIKE_KINDS)[number];

export interface LikeTarget {
  kind: LikeKind;
  id: string;
}

/** Most keys one request may ask about (a full catalog page is ~100 cards). */
export const MAX_LIKE_KEYS = 200;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INT_RE = /^[1-9][0-9]{0,15}$/;

export function likeKey(kind: LikeKind, id: string | number): string {
  return `${kind}:${id}`;
}

/** Parses and validates a like key. Legacy releases have integer ids; studio
 *  albums and tracks have UUIDs. Anything else is rejected. */
export function parseLikeKey(raw: unknown): LikeTarget | null {
  if (typeof raw !== "string") return null;
  const i = raw.indexOf(":");
  if (i <= 0) return null;
  const kind = raw.slice(0, i);
  const id = raw.slice(i + 1).trim();
  if (!(LIKE_KINDS as readonly string[]).includes(kind)) return null;
  if (kind === "release" ? !INT_RE.test(id) : !UUID_RE.test(id)) return null;
  return { kind: kind as LikeKind, id: kind === "release" ? id : id.toLowerCase() };
}

/** Unique, valid keys from a comma-separated query value, capped. */
export function parseLikeKeyList(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  for (const part of raw.split(",")) {
    const t = parseLikeKey(part.trim());
    if (t) seen.add(likeKey(t.kind, t.id));
    if (seen.size >= MAX_LIKE_KEYS) break;
  }
  return Array.from(seen);
}

/** The number shown beside ♪. Zero shows nothing (Karl: a wall of "♪ 0"
 *  makes the site look empty), then 1–999, then 1.2K / 12K / 1.2M. */
export function formatLikeCount(n: number | null | undefined): string | null {
  if (typeof n !== "number" || !Number.isFinite(n) || n <= 0) return null;
  const whole = Math.floor(n);
  if (whole < 1000) return String(whole);
  const fmt = (v: number, unit: string) => {
    const s = v < 10 ? v.toFixed(1) : String(Math.floor(v));
    return `${s.replace(/\.0$/, "")}${unit}`;
  };
  if (whole < 1_000_000) return fmt(Math.floor(whole / 100) / 10, "K");
  return fmt(Math.floor(whole / 100_000) / 10, "M");
}

/** Items in `items` whose key is in `rankedKeys`, in that ranked order. Used for
 *  the "Most liked this week" row: likes on a track that only appears inside
 *  an album card have no card of their own and are skipped. */
export function pickRanked<T extends { key: string }>(
  items: T[],
  rankedKeys: string[],
  limit: number,
): T[] {
  const byKey = new Map(items.map((it) => [it.key, it]));
  const out: T[] = [];
  for (const k of rankedKeys) {
    const it = byKey.get(k);
    if (it) out.push(it);
    if (out.length >= limit) break;
  }
  return out;
}
