// src/lib/profileSetup.ts
//
// "Your page" on first sign-in (Karl, 20 Oct 2026). 55% of members had a
// completely blank page and most did not know they had one, because sign-in
// always dropped them on /music.
//
//   * After sign-in with nowhere specific to go, /auth/start sends anyone
//     whose page is still blank to their own page, ONCE (remembered on the
//     account as user_metadata.profile_intro_seen_at, so it holds across
//     devices). A shared link (?next=) always wins. Everyone else lands on
//     /music exactly as before.
//   * On that arrival only, a brief translucent welcome greets them by name
//     ("Welcome, Name. This is your page.") and fades on its own. Karl wanted
//     a moment, not a permanent banner.
//
// Pure: no Supabase, React or Next imports, so tsx tests can load it.

/** Where every sign-in path lands when no real ?next= was given. */
export const START_PATH = "/auth/start";
/** The signed-in member's own page. */
export const OWN_PROFILE_PATH = "/social/profile";
/** Where a member with a set-up page (or no session) lands, as before. */
export const DEFAULT_LANDING = "/music";

/** user_metadata key: when the member was first shown their own page. */
export const PROFILE_INTRO_SEEN_KEY = "profile_intro_seen_at";

/** One-shot sessionStorage flag: /auth/start sets it, the profile page shows
 *  the welcome once and clears it. */
export const WELCOME_FLAG_KEY = "melori:welcome-to-page";
/** How long the welcome stays before fading on its own. */
export const WELCOME_VISIBLE_MS = 6000;

const filled = (value: string | null | undefined) => Boolean(value && value.trim());

/**
 * A photo the member chose, as opposed to one Google handed over at sign-in.
 * Google sign-ups arrive with a picture already filled in, so counting it as
 * "set up" meant they were never shown their own page (27 Dec 2026).
 */
function choseOwnPhoto(avatarUrl: string | null | undefined): boolean {
  return filled(avatarUrl) && !/^https?:\/\/[^/]*\.googleusercontent\.com\//i.test(avatarUrl!.trim());
}

/** A blank page: no profile photo of their own and no line about you. */
export function isBlankPage(input: {
  avatarUrl: string | null | undefined;
  bio: string | null | undefined;
}): boolean {
  return !choseOwnPhoto(input.avatarUrl) && !filled(input.bio);
}

/** Opens the edit window as the page loads; the emails link here. */
export const EDIT_PROFILE_PARAM = "edit";
export const EDIT_OWN_PROFILE_PATH = `${OWN_PROFILE_PATH}?${EDIT_PROFILE_PARAM}=1`;

/** What the Add button asks for (Karl, 27 Dec 2026). */
export const ADD_PHOTO_AND_BIO = "Add your profile picture and bio here";

/**
 * The Add prompt for a member's own page, or null once both are there. It asks
 * only for what is missing, and any picture counts, a Google one included.
 */
export function addPrompt(input: {
  avatarUrl: string | null | undefined;
  bio: string | null | undefined;
}): string | null {
  const photo = filled(input.avatarUrl);
  const bio = filled(input.bio);
  if (photo && bio) return null;
  if (photo) return "Add your bio here";
  if (bio) return "Add your profile picture here";
  return ADD_PHOTO_AND_BIO;
}

/**
 * Where /auth/start sends a member after sign-in: their own page, once, while
 * it is blank; otherwise the usual landing.
 */
export function startDestination(input: {
  signedIn: boolean;
  blank: boolean;
  introSeen: boolean;
}): string {
  if (!input.signedIn) return DEFAULT_LANDING;
  if (input.blank && !input.introSeen) return OWN_PROFILE_PATH;
  return DEFAULT_LANDING;
}

/** The handle handle_new_user() used to invent: user_ + first 8 of the id. */
export const PLACEHOLDER_USERNAME_RE = /^user_([0-9a-f]{8})$/i;

/**
 * Old placeholder handle -> the id range it came from, so links shared before
 * migration 118 still open the right page. null for any real handle.
 */
export function placeholderIdRange(username: string): { from: string; to: string } | null {
  const m = PLACEHOLDER_USERNAME_RE.exec(username.trim());
  if (!m) return null;
  const p = m[1].toLowerCase();
  return {
    from: `${p}-0000-0000-0000-000000000000`,
    to: `${p}-ffff-ffff-ffff-ffffffffffff`,
  };
}

/** Retired billing tiers that still sit in profiles.role on older accounts. */
const RETIRED_TIERS = new Set(["free", "superfan", "snappd"]);

/**
 * The label under a member's name. Melori has no paid tiers, so old plan names
 * (Free, Superfan, Snappd) are never shown; "artist" and "admin" still are.
 * Use this anywhere a role is printed instead of rendering profile.role raw.
 */
export function profileRoleLabel(role: string | null | undefined): string | null {
  const r = (role ?? "").trim();
  if (!r || RETIRED_TIERS.has(r.toLowerCase())) return null;
  return r;
}

/**
 * The name the welcome greets: display name, then a real username, then
 * "there". Auto-generated usernames (user_43a30cc3) are never shown.
 */
export function welcomeName(
  profile: { display_name?: string | null; username?: string | null } | null,
): string {
  const display = profile?.display_name?.trim();
  if (display) return display;
  const username = profile?.username?.trim();
  if (username && !/^user_[0-9a-f]{6,}$/i.test(username)) return username;
  return "there";
}
