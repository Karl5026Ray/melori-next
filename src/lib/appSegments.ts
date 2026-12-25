// The first part of every page address Melori has. A stranger asking for a page
// that needs an account is sent to the door; a stranger asking for something
// that does not exist gets a real 404 instead of a signup form pretending to be
// that page (site audit, 23 Dec 2026). scripts/site-quality.test.ts fails when a
// new folder in src/app is missing here.
export const APP_SEGMENTS: ReadonlySet<string> = new Set([
  "account",
  "account-info",
  "admin",
  "albums",
  "android",
  "app",
  "artists",
  "ask",
  "auth",
  "books",
  "catalog",
  "cinema",
  "connect",
  "dashboard",
  "faces",
  "featured-artist",
  "feedback",
  "forgot-password",
  "gallery",
  "go",
  "karlray",
  "links",
  "listen",
  "login",
  "mission",
  "morocco",
  "music",
  "my-artists",
  "onboarding",
  "open-letter",
  "photography",
  "photos",
  "platform",
  "privacy",
  "radio",
  "register",
  "reset-password",
  "search",
  "second-sense",
  "settings",
  "share",
  "shows",
  "social",
  "spaces",
  "studio",
  "support",
  "terms",
  "toolkit",
  "upload",
  "video",
]);

/** True when the address starts with a real Melori section. */
export function isKnownSection(pathname: string): boolean {
  const first = pathname.split("/")[1] ?? "";
  return first === "" || APP_SEGMENTS.has(first);
}
