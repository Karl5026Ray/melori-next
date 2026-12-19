// src/lib/signupCopy.ts
//
// One voice for signing up (Skip report Dec 2026, Karl + Tyrone brief,
// 18 Dec 2026). The site mixed "Join free / Create a Profile / Create your
// account / Sign Up" and three different stories about what an account
// unlocks. Every new-visitor button and access line reads from here, so the
// wording can only change in one place. scripts/signup-copy.test.ts pins it.

/** The one button label for a new visitor, everywhere. */
export const SIGNUP_CTA = "Create free account";

/** The one access line: what's free, and what a free account unlocks. */
export const ACCESS_LINE = "Press play free. A free account unlocks every full song and all the rooms.";

/** Karl's platform line (hero). Melori stays a platform, rooms named below it. */
export const HERO_TITLE = "Melori — it's not just about music.";
export const HERO_LINE =
  "It's an independent creator's home: a place to create, and to explore other creators, their influence, and their industry space.";

/** The one sign-in path. /social/auth is what every flow and the app use; /login renders the same form. */
export const SIGN_IN_PATH = "/social/auth";
