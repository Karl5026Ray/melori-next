// MM Talent — the one source for creator role badges and drop rules.
//
// Karl, 9 Dec 2026: every member is already approved; a badge only shows what
// you do. Up to two roles. Picking one opens The Drop.
//
// The ids here MUST match the CHECK constraint in
// supabase/migrations/113_mm_talent.sql (scripts/mm-talent.test.ts compares them).

export type RoleFamily = "performer" | "visual" | "maker";

export type CreativeRole = {
  id: string;
  label: string;
  family: RoleFamily;
  /** Single SVG path, 24x24 viewBox, drawn as a stroke. */
  icon: string;
};

export const FAMILY_COLORS: Record<RoleFamily, string> = {
  performer: "#FF7A1A",
  visual: "#1FC8B6",
  maker: "#C9A84C",
};

export const FAMILY_LABELS: Record<RoleFamily, string> = {
  performer: "Performers",
  visual: "Visual",
  maker: "Makers",
};

export const CREATIVE_ROLES: CreativeRole[] = [
  { id: "singer", label: "Singer", family: "performer", icon: "M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v3M8 21h8" },
  { id: "rapper", label: "Rapper / MC", family: "performer", icon: "M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4" },
  { id: "dancer", label: "Dancer", family: "performer", icon: "M13 2a2 2 0 1 1 0 4a2 2 0 1 1 0-4M8 21l3-6 3 2v4M11 15l1-6 4 3 3-1M12 9l-4 1-2 3" },
  { id: "actor", label: "Actor", family: "performer", icon: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" },
  { id: "dj", label: "DJ", family: "performer", icon: "M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M9.5 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0" },
  { id: "model", label: "Model", family: "visual", icon: "M12 7a2 2 0 1 1 2-2c0 1.2-2 1.6-2 3l8.5 6.2c.8.6.4 1.8-.6 1.8H4.1c-1 0-1.4-1.2-.6-1.8L12 8" },
  { id: "photographer", label: "Photographer", family: "visual", icon: "M4 8h3l2-3h6l2 3h3v11H4zM8.5 13a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0" },
  { id: "videographer", label: "Videographer", family: "visual", icon: "M5 7h8a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM15 11l6-3v8l-6-3" },
  { id: "producer", label: "Producer", family: "maker", icon: "M6 4v16M12 4v16M18 4v16M4 13h4v3H4zM10 7h4v3h-4zM16 11h4v3h-4z" },
  { id: "writer", label: "Writer", family: "maker", icon: "M4 20l4-1 11-11-3-3L5 16zM14 7l3 3" },
];

export const MAX_ROLES = 2;
export const ROLE_IDS = CREATIVE_ROLES.map((r) => r.id);
const BY_ID = new Map(CREATIVE_ROLES.map((r) => [r.id, r]));

export function roleById(id: string): CreativeRole | undefined {
  return BY_ID.get(id);
}

export function roleColor(role: CreativeRole): string {
  return FAMILY_COLORS[role.family];
}

/**
 * Clean whatever a client sent into a valid role list: known ids only, no
 * repeats, at most two, in the order picked. Returns null when the input is not
 * an array at all (so the API can answer 400 rather than silently clearing).
 */
export function normalizeRoles(input: unknown): string[] | null {
  if (!Array.isArray(input)) return null;
  const out: string[] = [];
  for (const v of input) {
    if (typeof v !== "string") continue;
    const id = v.trim().toLowerCase();
    if (BY_ID.has(id) && !out.includes(id)) out.push(id);
    if (out.length === MAX_ROLES) break;
  }
  return out;
}

/** Roles from a DB row, dropping anything unknown. */
export function rolesOf(value: unknown): CreativeRole[] {
  return (normalizeRoles(value) ?? []).map((id) => BY_ID.get(id)!);
}

/** A member with at least one role may post to The Drop. */
export function canDrop(roles: unknown): boolean {
  return (normalizeRoles(roles) ?? []).length > 0;
}

/** Below this size the icon turns to mush, so the badge becomes a colour dot. */
export const BADGE_ICON_MIN_AVATAR = 48;

/** Badge diameter for an avatar of a given size. */
export function badgeSize(avatarPx: number): number {
  if (avatarPx < BADGE_ICON_MIN_AVATAR) return Math.max(12, Math.round(avatarPx * 0.4));
  return Math.round(avatarPx * 0.36);
}

// ---------------------------------------------------------------- The Drop

export type DropKind = "song" | "event" | "video";
export const DROP_KINDS: DropKind[] = ["song", "event", "video"];

const MELORI_HOSTS = new Set([
  "melorimusic.org",
  "www.melorimusic.org",
  "melori.org",
  "www.melori.org",
]);

/**
 * A song drop links to a release that is already on Melori, so nothing new is
 * uploaded or stored. Accepts a full melorimusic.org / melori.org URL or a
 * site-relative path; returns the path to store, or null.
 */
export function meloriReleasePath(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const raw = input.trim();
  if (!raw) return null;
  let path: string;
  if (raw.startsWith("/") && !raw.startsWith("//")) {
    path = raw;
  } else {
    let url: URL;
    try {
      url = new URL(raw.includes("://") ? raw : `https://${raw}`);
    } catch {
      return null;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (!MELORI_HOSTS.has(url.hostname.toLowerCase())) return null;
    path = url.pathname + url.search;
  }
  if (!/^\/(albums|listen|music|artists|catalog|featured-artist)\b/.test(path)) return null;
  return path.slice(0, 300);
}

/** YYYY-MM-DD for today or later (event dates in the past are refused). */
export function validEventDate(input: unknown, today = new Date()): string | null {
  if (typeof input !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(input)) return null;
  const d = new Date(`${input}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== input) return null;
  const todayStr = today.toISOString().slice(0, 10);
  // Allow "yesterday" in UTC so a Chicago evening isn't refused as past.
  const yesterday = new Date(Date.parse(`${todayStr}T00:00:00Z`) - 86_400_000)
    .toISOString()
    .slice(0, 10);
  return input >= yesterday ? input : null;
}

/** Flyers live in the covers bucket under talent-flyers/<uid>/; nothing else is accepted. */
export function flyerPathPrefix(userId: string): string {
  return `talent-flyers/${userId}/`;
}

/**
 * The flyer path the upload route handed out: talent-flyers/<uid>/<name> with a
 * safe file name. The API builds the public URL from this itself, so a client
 * can never point moderation or the card at a URL of its choosing.
 */
export function isOwnFlyerPath(p: unknown, userId: string): p is string {
  if (typeof p !== "string") return false;
  const prefix = flyerPathPrefix(userId);
  if (!p.startsWith(prefix)) return false;
  const name = p.slice(prefix.length);
  return /^[A-Za-z0-9._-]{1,80}$/.test(name) && !name.includes("..");
}

export function cleanText(input: unknown, max: number): string | null {
  if (typeof input !== "string") return null;
  const t = input.trim().replace(/\s+/g, " ");
  return t ? t.slice(0, max) : null;
}

/** Columns + author for a drop card (shared by the hub and drops routes). */
export const TALENT_DROP_SELECT =
  "id, kind, title, body, link_url, youtube_id, flyer_url, event_date, event_time, venue, city, created_at, expires_at, author:profiles!talent_drops_author_id_fkey(id, username, display_name, avatar_url, creative_roles)";
