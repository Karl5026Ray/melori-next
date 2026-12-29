/* eslint-disable no-console */
// scripts/signup-wall.test.ts
//
// Pins WHO CAN GET IN WITHOUT AN ACCOUNT.
//
// Before this wall, src/proxy.ts gated exactly one path — `/`. Every one of the
// 22 routes under /social answered 200 to a stranger, along with /dashboard,
// /settings, /upload and /studio. Several of those "checked" the session in a
// useEffect that runs AFTER the page has rendered, so the content shipped first
// and the redirect arrived second.
//
// The gate is an ALLOWLIST for a reason: a blocklist fails open every time
// someone adds a route, and nobody notices until a stranger is reading the feed.
// This test is the other half of that — it pins the allowlist's CONTENTS, so
// widening it is a deliberate act with a diff someone has to approve, not a
// side effect of a refactor.
//
// The two directions matter equally:
//   • a public route going dark silently breaks Karl's advertising, or worse,
//     locks the signup page behind signup;
//   • a gated route going public is the leak this whole change exists to close.
//
// Run:  npx tsx scripts/signup-wall.test.ts

import { gateRedirectTarget, isPublicPath, teaserFor } from "@/proxy";
import { safeNextPath } from "@/lib/mediaSetupMarker";
import { doorReason } from "@/lib/doorReason";

let checks = 0;
let failures = 0;
const ok = (label: string) => { checks += 1; console.log(`  ok    ${label}`); };
const bad = (label: string) => { checks += 1; failures += 1; console.log(`  FAIL  ${label}`); };

// ---------------------------------------------------------------------------
// Public: the four groups the wall deliberately lets through.

const PUBLIC: [string, string][] = [
  // 1. The advertising.
  ["/gallery", "the gallery index — Karl's photography is the public surface"],
  ["/gallery/some-client-shoot", "an individual delivered gallery"],
  ["/photography", "the legacy path clients already hold (redirects to /gallery)"],
  ["/about", "Karl's introduction — the other half of the advertising"],
  ["/books", "Karl's books — links out to Amazon, advertising like the gallery"],
  ["/karlray", "Karl's link-in-bio page — every social bio points here"],
  ["/karlray/morocco", "Karl's Morocco trip updates — linked from his trip support page"],
  ["/morocco", "the Morocco trip support page — shared with people who have no account"],
  ["/second-sense", "the free song checker — shared links bring new artists in"],
  ["/links", "Karl's channel links — the link on his Facebook profile"],
  ["/app", "the app link on flyers and QR codes"],

  // 1b. The live surfaces, described rather than shown. These pages carry no
  //     member data at all — see src/components/marketing/FeatureTeaser.tsx.
  ["/faces", "the MM Faces teaser"],
  ["/spaces", "the MM Spaces teaser"],
  ["/cinema", "the MM Cinema teaser"],
  ["/radio", "the Radio teaser"],
  ["/listen", "the Music teaser (the tab bar's Explore, signed out)"],

  // 2. The artists. Gating these would hide Kaiel R and Gloria Joy Rivers from
  //    search, which is backwards for a platform that needs traffic.
  ["/artists", "the artist index"],
  ["/artists/kaiel-r", "an artist profile"],
  ["/artists/gloria-joy-rivers", "an artist profile"],
  // 2b. Album pages (2026-10-15) so search can index releases. Listening stays
  //     members-only: the stream routes 401 a stranger (api-signin-wall test).
  ["/albums/some-release", "a release page"],
  ["/music/album/some-album", "a studio album page"],

  // 3. The way in. Gating any of these locks the front door from the inside.
  ["/platform", "the door itself"],
  ["/register", "signup"],
  ["/login", "sign in"],
  ["/social/auth", "the social sign-in surface"],
  ["/auth/callback", "the email-confirmation landing"],
  ["/forgot-password", "password recovery"],
  ["/android", "the Android beta-tester signup — testers usually have no account yet"],
  ["/reset-password", "password reset"],

  // 4. The obligations. App Review requires these without an account, and a
  //    privacy policy behind a login is indefensible anyway.
  ["/privacy", "privacy policy"],
  ["/terms", "terms"],
  ["/support", "support"],
  ["/mission", "the mission page"],
  ["/account-info", "the native account-info page"],
  ["/account/delete", "the Google Play account-deletion page"],

  // Runs its own JWT gate; adding it to the door locks Karl out.
  ["/admin", "the admin login page"],
];

for (const [path, why] of PUBLIC) {
  if (isPublicPath(path)) ok(`${path} stays public — ${why}`);
  else bad(`${path} is NO LONGER public — ${why}`);
}

// ---------------------------------------------------------------------------
// Gated: everything a stranger used to be able to read.

const GATED: string[] = [
  // Every social surface that answered 200 to a stranger before this wall.
  "/social",
  "/social/profile",
  "/social/profile/someone",
  "/social/messages",
  "/social/messages/abc123",
  "/social/spaces",
  "/social/spaces/create",
  "/social/spaces/abc123",
  "/social/cinema",
  "/social/cinema/create",
  "/social/cinema/abc123",
  "/social/live",
  "/social/live/abc123",
  "/social/discover",
  "/social/radio",
  "/social/video",
  // /social/mirror is public as an exact path (2026-12-29), asserted below.
  "/social/mirror/anything",
  "/social/blocked",
  // The catalog: since #353 every play button answers 401 to a stranger, so
  // showing it was showing a product they cannot use.
  "/music",
  "/music/123",
  "/music/album",
  "/albums",
  "/featured-artist",
  // Surfaces that only redirected AFTER rendering.
  "/dashboard",
  "/settings",
  "/upload",
  "/studio",
  "/studio/services",
  // Account and commerce.
  "/account",
  "/onboarding",
  "/video",
  "/superfan",
];

for (const path of GATED) {
  if (!isPublicPath(path)) ok(`${path} requires an account`);
  else bad(`${path} IS REACHABLE WITHOUT AN ACCOUNT`);
}

// ---------------------------------------------------------------------------
// The specific trap: /social/auth is public, so a careless "/social" prefix
// would open all 22 social routes at once. This is the assertion that catches
// that exact mistake.

if (isPublicPath("/social/auth") && !isPublicPath("/social/spaces")) {
  ok("/social/auth is public WITHOUT opening the rest of /social");
} else {
  bad("the /social/auth exception has leaked into the rest of /social");
}

// ---------------------------------------------------------------------------
// Teaser routing: a signed-out visitor who clicked a shared room link should
// land on the page describing that room, not on a bare signup form.

const TEASERS: [string, string][] = [
  ["/social/live", "/faces"],
  ["/social/live/abc123", "/faces"],
  ["/social/spaces", "/spaces"],
  ["/social/spaces/abc123", "/spaces"],
  ["/social/spaces/create", "/spaces"],
  ["/social/cinema", "/cinema"],
  ["/social/cinema/abc123", "/cinema"],
  ["/social/radio", "/radio"],
  // 2 Oct 2026: the tab bar's Explore and Chat. They used to fall through to
  // the bare door (the old assertion below listed both); a signed-out visitor
  // tapping them had no idea why they were looking at a signup form.
  ["/music", "/listen"],
  ["/music/123", "/listen"],
  ["/music/album/some-album", "/listen"],
  // 27 Nov 2026: Explore opens sitewide search, which lists the catalog.
  ["/search", "/listen"],
  ["/social/messages", "/platform?reason=chat"],
  ["/social/messages/abc123", "/platform?reason=chat"],
];

for (const [from, to] of TEASERS) {
  const got = teaserFor(from);
  if (got === to) ok(`${from} sends a stranger to ${to}`);
  else bad(`${from} should send a stranger to ${to}, got ${String(got)}`);
}

// The /music prefix must not swallow a sibling it was never meant to cover.
if (teaserFor("/musicians") === null) ok("/musicians is not treated as the catalog");
else bad("the /music prefix swallowed a sibling route");

// /listen is public as an exact path only: it is copy, not a catalog.
if (isPublicPath("/listen") && !isPublicPath("/listen/anything")) {
  ok("/listen is public without opening anything beneath it");
} else {
  bad("/listen public status is wrong");
}

// Melori Mirror (Karl, 2026-12-29): the feed is public as an exact path only,
// and it must not open the rest of /social with it.
if (
  isPublicPath("/social/mirror") &&
  !isPublicPath("/social/mirror/anything") &&
  !isPublicPath("/social") &&
  !isPublicPath("/social/messages")
) {
  ok("/social/mirror is public without opening the rest of /social");
} else {
  bad("/social/mirror public status is wrong");
}

// The door only ever shows reasons it knows; a URL can't make it print text.
if (doorReason("?reason=chat") === "Sign in to see your messages.") {
  ok("?reason=chat shows the messages line on the door");
} else {
  bad(`?reason=chat should show the messages line, got ${String(doorReason("?reason=chat"))}`);
}
for (const search of ["", "?reason=", "?reason=<b>hi</b>", "?reason=toString", "?reason=__proto__"]) {
  if (doorReason(search) === null) ok(`door ignores ${JSON.stringify(search)}`);
  else bad(`door printed something for ${JSON.stringify(search)}`);
}

// /android is public as an exact path only.
if (isPublicPath("/android") && !isPublicPath("/android/anything") && !isPublicPath("/androids")) {
  ok("/android is public without opening anything beneath or beside it");
} else {
  bad("/android public status is wrong");
}

// Everything else falls through to the door rather than guessing.
for (const path of ["/dashboard", "/settings", "/social/profile", "/upload"]) {
  if (teaserFor(path) === null) ok(`${path} has no teaser — it meets the door`);
  else bad(`${path} unexpectedly has a teaser`);
}

// The prefix must not swallow a sibling: /social/livestream is not Faces.
if (teaserFor("/social/livestream") === null) {
  ok("/social/livestream is not treated as a Faces room");
} else {
  bad("the /social/live prefix swallowed a sibling route");
}

// A prefix entry must not match a longer sibling it was never meant to cover.
if (!isPublicPath("/gallerylistings") && isPublicPath("/gallery/x")) {
  ok("/gallery/ matches children without matching /gallerylistings");
} else {
  bad("the /gallery prefix matches a sibling route it should not");
}

// ---------------------------------------------------------------------------
// The wall keeps the destination (14 Oct 2026). A member whose cookie Safari
// evicted tapped a shared Cinema room link and lost the room: the redirect to
// the teaser dropped it. The target must carry ?next= and the teaser/door must
// be able to send them straight back.

const ROOM = "/social/cinema/2b8535f1-f9b0-4faa-86d6-2362aeec64b9";
const roomTarget = new URL(gateRedirectTarget(ROOM), "https://melorimusic.org");
if (roomTarget.pathname === "/cinema") ok("a Cinema room link still lands on the Cinema teaser");
else bad(`a Cinema room link landed on ${roomTarget.pathname}`);
if (roomTarget.searchParams.get("next") === ROOM) ok("the room travels along as ?next=");
else bad(`?next= was ${JSON.stringify(roomTarget.searchParams.get("next"))}`);
if (safeNextPath(roomTarget.searchParams.get("next")) === ROOM) {
  ok("the guard the teaser and the door use accepts the room path");
} else {
  bad("safeNextPath rejected the room path, so nobody gets back to the room");
}

const withQuery = new URL(gateRedirectTarget("/social/spaces/abc", "?invite=1"), "https://x.test");
if (withQuery.searchParams.get("next") === "/social/spaces/abc?invite=1") {
  ok("the link's own query string survives inside ?next=");
} else {
  bad("the link's query string was lost or leaked into the teaser URL");
}

// The chat door already has ?reason=; next must be added, not replace it.
const chat = new URL(gateRedirectTarget("/social/messages/42"), "https://x.test");
if (chat.pathname === "/platform" && chat.searchParams.get("reason") === "chat" &&
    chat.searchParams.get("next") === "/social/messages/42") {
  ok("the chat door keeps ?reason=chat and gains ?next=");
} else {
  bad(`chat door target was ${chat.pathname}${chat.search}`);
}

const plain = new URL(gateRedirectTarget("/settings"), "https://x.test");
if (plain.pathname === "/platform" && plain.searchParams.get("next") === "/settings") {
  ok("a route with no teaser goes to the door with ?next=");
} else {
  bad(`/settings target was ${plain.pathname}${plain.search}`);
}

// ?next= is attacker-controllable on the teaser URL; the guard must hold.
for (const evil of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)"]) {
  if (safeNextPath(evil, "") === "") ok(`refuses ${JSON.stringify(evil)} as a return path`);
  else bad(`accepted ${JSON.stringify(evil)} as a return path`);
}

console.log(`\n${checks - failures}/${checks} checks passed`);
process.exit(failures ? 1 : 0);
