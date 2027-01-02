import { NextResponse } from "next/server";
import {
  isAuthCookieName,
  isLegacySupabaseAuthCookieName,
} from "@/lib/authStorageKey";
import type { NextRequest } from "next/server";
import { jwtVerify } from "jose";
import { getAdminSecretKey } from "@/lib/admin-secret";
import { isKnownSection } from "@/lib/appSegments";

// Do NOT fall back to a hard-coded secret — the previous fallback string was
// public in this repo, so a misconfigured production env would let anyone
// forge an admin_session JWT. Route through getAdminSecretKey() so the
// proxy and the API routes agree on what counts as a configured secret
// (must be set AND at least 16 chars). If it's not configured, refuse to
// admit anyone and force them back to the login page.
const ADMIN_SECRET_KEY = getAdminSecretKey();

// ---------------------------------------------------------------------------
// The door.
//
// A signed-out visitor gets /platform — the signup page — instead of the
// catalog. This is not cosmetic: since #353 the stream routes answer 401 to an
// unauthenticated caller, so every play button on the catalog is a dead end for
// someone who is not signed in. Showing them the catalog first is showing them
// a product they cannot use.
//
// WHY THIS LIVES HERE AND NOT IN app/page.tsx
// -------------------------------------------
// The home page is ISR (`export const revalidate = 60`) and that is
// load-bearing. Branching on auth state inside the page makes the route dynamic
// again, and Next.js stamps every dynamic response with `no-store` — the exact
// directive that makes iOS WKWebView wrappers discard a healthy 200 and show
// "This page couldn't load". Issue #280 and PRs #282/#284 were spent getting rid
// of it. The proxy runs before the page and does not touch its caching.
//
// WHY A COOKIE CHECK IS ENOUGH HERE (AND WHY IT ISN'T ALONE)
// ----------------------------------------------------------
// supabaseCookieStorage.ts makes cookies the primary session store, so the
// presence of the session cookie is an accurate signal for almost every
// visitor. WHICH cookie is not obvious and this comment used to name the wrong
// one: supabase-js's default `sb-<ref>-auth-token`, when Melori overrides
// storageKey to AUTH_STORAGE_KEY ("melori-auth"). The gate below therefore
// matched nothing and bounced every signed-in member to the door, which sent
// them back — a login loop for everyone. Both names now come from
// src/lib/authStorageKey.ts. It is a PRESENCE test, not verification — a
// stale cookie means someone sees the app instead of the door, which is the
// harmless direction; the reverse would lock a real member out of their own
// site.
//
// The gap it cannot close: WebKit's ITP caps script-written cookies at 7 days
// regardless of Max-Age, so an iOS member can hold a live session in the
// localStorage mirror with no cookie left. /platform handles that itself — it
// calls supabase.auth.getSession() on mount and forwards a real session to
// /music. So an evicted cookie costs one redirect, never a login.
const DOOR_PATH = "/platform";

// ---------------------------------------------------------------------------
// What stays public.
//
// Karl, 2026-09-07: "All of my social links work without an account as of now
// ... hide everything until an account is made. I am only leaving the
// photography exposed because I am a photographer and I could use this as a way
// to advertise."
//
// Until now the door covered exactly one path — `/`. Every one of the 22 routes
// under /social was reachable signed out, as were /dashboard, /settings and
// /upload, several of which only checked the session in a useEffect AFTER the
// page had already rendered and shipped its content.
//
// This is an ALLOWLIST, not a blocklist, and that is the whole point: a
// blocklist silently fails open every time someone adds a route. Anything not
// named here meets the door.
//
// The four groups, and why each is public:
//   1. The advertising  — the photography gallery, Karl's own introduction and
//      his books (/books, which only links out to Amazon), his song catalog
//      (/catalog, which only links out to each song's streaming page),
//      plus a page for each live room describing what happens inside it. This
//      is the surface that has to be findable by a stranger.
//   2. The artists      — read-only profile pages. Gating these would hide
//      KAIEL R and Gloria Joy Rivers from Google, which is the opposite of what
//      a platform short on traffic needs.
//   3. The way in       — the door itself, sign-in, registration and password
//      recovery. Gating the signup page behind signup is the classic own goal.
//   4. The obligations  — privacy, terms, support, mission, and the native
//      account-info page. App Review requires these reachable without an
//      account, and hiding a privacy policy behind a login is indefensible
//      regardless.
//
// /admin is here because it runs its own JWT gate below; adding it to the door
// would lock Karl out of his own dashboard.
const PUBLIC_EXACT = new Set([
  "/about",
  "/account-info",
  // Google Play's Data safety form requires the account-deletion URL to be
  // reachable signed out — people who can no longer sign in use its email
  // fallback. Exact match only: /account itself stays gated.
  "/account/delete",
  "/admin",
  // The Android beta-tester signup. Most testers have no account yet, and
  // the Play Store opt-in flow depends on them reaching this page.
  "/android",
  // Ask Melori (Melori Brain, 2026-12-18): answers only from verified, public
  // facts. Its box posts to the public /api/ask.
  "/ask",
  // One link for the app on any phone (2026-10-17): flyers and QR codes.
  "/app",
  // In-app feedback + star ratings (2026-12-03): testers rate without signing in.
  "/feedback",
  "/artists",
  "/books",
  "/catalog",
  "/cinema",
  "/faces",
  "/forgot-password",
  // Karl's link-in-bio page (2026-10-17): every social bio points here.
  "/karlray",
  // Karl's Morocco trip updates (2026-11-17): linked from his trip support
  // page, which is shared with people who have no Melori account.
  "/karlray/morocco",
  // The Morocco trip support page itself (static public/morocco.html, served
  // at /morocco by a rewrite in next.config.js). Shared in K-1 visa groups.
  "/morocco",
  // Where Stripe sends Morocco supporters after paying (optional gift address).
  "/morocco/thank-you",
  // Karl's channel links (2026-10-22): the one link on his Facebook profile.
  "/links",
  "/gallery",
  // Taste & Grace (2027-01-01): Grace's page and her free meal planner (a
  // static page, rewritten in next.config.js). Shared from her YouTube channel.
  "/grace",
  "/grace/meal-planner",
  "/listen",
  "/login",
  "/mission",
  // Karl's open letter to Congress (2026-11-14): shared on Facebook to people
  // with no Melori account. Signing is public too (/api/open-letter).
  "/open-letter",
  "/photography",
  // School picture-day pickup (2026-12-23): parents have a code, not an account.
  "/photos",
  "/platform",
  "/privacy",
  "/radio",
  "/register",
  "/reset-password",
  // Second Sense (2026-12-25): the free song checker (static page, rewritten in
  // next.config.js). Public so shared links bring new artists in.
  "/second-sense",
  // Share & Feedback (2026-12-03): reached from shared links by people with
  // no account. Its comments box posts to the public /api/feedback.
  "/share",
  // Melori Radio shows (2026-11-26): free to everyone, shared as links and
  // played on the door as advertising. Playing goes through
  // /api/shows/[id]/stream, which only ever signs a type='show' row.
  "/shows",
  // Melori Mirror (Karl, 2026-12-29): "Make Melori Mirror public until we have
  // a following, we currently have nothing." New visitors had never seen it:
  // tapping Mirror signed out landed on the bare signup form. The FEED is
  // public (watch, scroll); liking, commenting, posting, going live and the
  // live-presence row still need an account. Exact path only — nothing else
  // under /social opens.
  "/social/mirror",
  "/spaces",
  "/support",
  "/terms",
]);

// Album pages (Karl, 2026-10-15): "Open albums publicly". Google could only
// index the 25 artist pages; 81 releases sat behind the wall. The PAGE is
// public (cover, title, tracklist, description); LISTENING is not — every
// play goes through /api/tracks/[id]/stream, which answers 401 to a stranger,
// and the pages strip storage paths before they reach the browser
// (src/lib/publicTrack.ts). Prefixes only: the /albums and /music indexes
// stay members-only.
const PUBLIC_PREFIXES = [
  "/albums/",
  "/music/album/",
  "/artists/",
  // Creator kit QR short links (Karl, 8 Dec 2026): a stranger scanning a
  // flyer must reach the artist, never the sign-in door.
  "/go/",
  "/auth/",
  // Per-collection book share links and their cover previews (2026-11-29):
  // posted in Facebook groups, so strangers and Facebook's link-preview reader
  // must reach them signed out, or the post shows no cover.
  "/books/",
  "/gallery/",
  "/reset-password/",
  "/shows/",
  "/social/auth",
];

export function isPublicPath(pathname: string): boolean {
  if (PUBLIC_EXACT.has(pathname)) return true;
  return PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

// ---------------------------------------------------------------------------
// Where a signed-out visitor lands instead of the bare door.
//
// Karl: "Faces should have a page telling people to join etc.... MM space, MM
// cinema, radio."
//
// Sending every stranger to /platform threw away the reason they clicked. A
// link to a Cinema screening and a link to a Spaces room are different
// invitations, and both were being answered with the same signup form.
//
// So each live surface has a public page describing it (src/app/faces,
// /spaces, /cinema, /radio) and the gate sends people there. A shared room link
// still lands somewhere that makes sense, and the four features finally have
// something Google can index — they were previously invisible behind /social.
//
// /music and /social/messages (2 Oct 2026, outside review): they are the tab
// bar's "Explore" and "Chat", so signed-out visitors tap them all the time and
// were bounced to the signup form with no idea why. /music gets its own public
// page (/listen — the catalog itself stays members-only). A DM inbox has
// nothing to preview, so /social/messages goes to the door with a reason the
// door turns into one line: "Sign in to see your messages."
const TEASER_FOR: [prefix: string, teaser: string][] = [
  ["/social/live", "/faces"],
  ["/social/spaces", "/spaces"],
  ["/social/cinema", "/cinema"],
  ["/social/radio", "/radio"],
  ["/social/messages", `${DOOR_PATH}?reason=chat`],
  ["/music", "/listen"],
  // Sitewide search (2026-11-27) lists the catalog, so it shares /music's
  // wall and its teaser.
  ["/search", "/listen"],
];

export function teaserFor(pathname: string): string | null {
  const hit = TEASER_FOR.find(
    ([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  return hit ? hit[1] : null;
}

/**
 * Where the wall sends a request that carries no session cookie, WITH the page
 * it was going to as `?next=`.
 *
 * "No cookie" is not "signed out". Safari's ITP deletes script-written cookies
 * after 7 days while the session lives on in the localStorage mirror, so a
 * member tapping a shared room link (14 Oct 2026, Karl, a Cinema room opened in
 * Safari) arrived here holding a perfectly good session. The redirect used to
 * drop the room: the teaser had no way back to it, so the member signed in
 * again and still had to go find the room. Carrying the path lets the teaser
 * forward a live session straight back (it restores the cookie on the way) and
 * lets a real sign-in return to the room instead of the home screen.
 */
export function gateRedirectTarget(pathname: string, search = ""): string {
  const target = new URL(teaserFor(pathname) ?? DOOR_PATH, "https://gate.invalid");
  target.searchParams.set("next", `${pathname}${search}`);
  return `${target.pathname}${target.search}`;
}

/**
 * Does this request carry a session cookie?
 *
 * READ THE COMMENT IN src/lib/authStorageKey.ts BEFORE CHANGING THIS.
 *
 * This function used to hard-code `sb-<project-ref>-auth-token`, the name
 * supabase-js uses when `storageKey` is left at its default. Melori overrides
 * `storageKey` to "melori-auth" (src/lib/supabase.ts), and the cookie adapter
 * writes it chunked as `melori-auth.0`, `melori-auth.1`, … So the pattern
 * matched NOTHING on a real signed-in browser: the gate concluded "no session"
 * for every member on every gated route and redirected them to the door, which
 * saw a valid session client-side and sent them back. A closed loop, shipped to
 * production, locking out everyone who had an account.
 *
 * Both names are now derived from one exported constant, so the writer and the
 * reader cannot drift apart again. The legacy supabase-js format is still
 * accepted: members who signed in before the cookie adapter shipped hold a real
 * session in that shape, and deploy day should not sign them out.
 */
function hasSupabaseSession(request: NextRequest): boolean {
  return request.cookies
    .getAll()
    .some(
      (cookie) =>
        (isAuthCookieName(cookie.name) ||
          isLegacySupabaseAuthCookieName(cookie.name)) &&
        cookie.value.length > 0,
    );
}

// ---------------------------------------------------------------------------
// melori.org — the front door as its own domain.
//
// melori.org is a signup surface only. It is deliberately NOT a second copy of
// the app: Supabase session cookies are host-scoped, so letting people sign in
// on both domains would give every member two independent sessions, and
// NEXT_PUBLIC_APP_URL (one value, melorimusic.org) would throw them across
// domains mid-flow anyway.
//
// NOTE: melori.org is NOT in mobile/capacitor.config.json allowNavigation.
// Nothing reachable inside the native wrapper may link here.
const PLATFORM_HOSTS = new Set(["melori.org", "www.melori.org"]);
const APP_ORIGIN = "https://melorimusic.org";

// ---------------------------------------------------------------------------
// Cache-Control override for HTML document navigations.
//
// WHY: Pages using `export const dynamic = 'force-dynamic'` cause Next.js to
// auto-emit
//   Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate
// on the HTML response. The `no-store` directive reliably causes iOS wrapper
// browsers built on WKWebView (Comet, Chrome iOS, in-app WebViews) to discard
// the response after receiving it — the user sees "This page couldn't load"
// even though the origin returned HTTP 200 with a full HTML body. Safari
// native is unaffected because it doesn't wrap WKWebView.
//
// We initially tried overriding via next.config.js headers() (PR #224), but
// the framework runtime sets Cache-Control AFTER the config-level headers
// are applied for force-dynamic pages, so the config value was silently
// overridden. Proxy (fka middleware) runs on the response path and CAN
// override runtime-set headers.
//
// SEMANTICS: `no-cache` still forces revalidation on every navigation, so
// users always see fresh HTML and cookies/auth state is never stale.
// Dropping `no-store` lets the browser hold the response in its memory
// pipeline long enough to render it, which is what WKWebView wrappers need.
//
// SCOPE: Only HTML document navigations. `/api/*`, `/_next/*`, static
// assets, and anything with a file extension are excluded via the matcher
// so they keep their existing (correct) cache headers.
const FRIENDLY_HTML_CACHE_CONTROL = "private, no-cache, must-revalidate";

function applyHtmlCacheControl(res: NextResponse): NextResponse {
  res.headers.set("Cache-Control", FRIENDLY_HTML_CACHE_CONTROL);
  return res;
}

function rewriteToDoor(request: NextRequest): NextResponse {
  const url = request.nextUrl.clone();
  url.pathname = DOOR_PATH;
  return applyHtmlCacheControl(NextResponse.rewrite(url));
}

// ---------------------------------------------------------------------------
// Admin dashboard gate.
//
// Protects the admin dashboard page routes only. The `/admin` login page is
// public, and `/api/admin/*` routes verify the session themselves.
async function guardAdmin(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  // The login page itself is always accessible.
  if (pathname === "/admin") {
    return NextResponse.next();
  }

  if (!ADMIN_SECRET_KEY) {
    // Secret not configured — dump the caller back to /admin. The login page
    // will show a friendly message from the API's 503 response.
    return NextResponse.redirect(new URL("/admin", request.url));
  }

  const token = request.cookies.get("admin_session")?.value;

  if (!token) {
    return NextResponse.redirect(new URL("/admin", request.url));
  }

  try {
    await jwtVerify(token, ADMIN_SECRET_KEY);
    return NextResponse.next();
  } catch {
    return NextResponse.redirect(new URL("/admin", request.url));
  }
}

/**
 * melori.org routing. Returns null for every other host.
 *
 * A wrapper request should never arrive here because melori.org is not in
 * allowNavigation.
 */
function routePlatformHost(
  request: NextRequest,
  pathname: string,
): NextResponse | null {
  const host = (request.headers.get("host") ?? "").toLowerCase().split(":")[0]!;
  if (!PLATFORM_HOSTS.has(host)) return null;

  if (pathname === "/") return rewriteToDoor(request);

  return NextResponse.redirect(
    new URL(`${pathname}${request.nextUrl.search}`, APP_ORIGIN),
    308,
  );
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  const platformRoute = routePlatformHost(request, pathname);
  if (platformRoute) return platformRoute;

  // "/" is the homepage for EVERYONE (Karl, 2 Dec 2026: "I need that
  // independent creators screen to be the home screen. If a person is signed
  // in they can press Music to go home."). Signed-in members see the same
  // cached page with a Music button instead of the sign-up parts; the page
  // decides that in the browser (DoorSessionMode), never in the proxy, so it
  // stays one cached document.
  if (pathname === "/") return rewriteToDoor(request);

  // The door. Everything that is not on the public allowlist above requires a
  // session.
  //
  // `/` is REWRITTEN rather than redirected — the URL stays `/` and the door
  // renders in place, which is the behaviour melorimusic.org has had since the
  // door shipped, and it keeps the home page's ISR caching intact.
  //
  // Every other gated path REDIRECTS — to the page describing that room when
  // there is one, otherwise to the door. A rewrite would leave the address bar
  // reading /social/messages while showing a signup form, which looks like a
  // bug rather than a wall.
  //
  // This is a cookie PRESENCE test, deliberately (see hasSupabaseSession). It is
  // the optimistic pre-filter, not the security boundary: pages, route handlers
  // and RLS still have to verify the caller. Supabase's own guidance is explicit
  // that a session read in proxy code is not trustworthy on its own.
  //
  // An address that matches no section of the site is not gated, it is wrong:
  // let it through so Next answers with the branded 404 page and a 404 status.
  // Nothing private can be reached this way, because no page exists there.
  if (
    !isPublicPath(pathname) &&
    isKnownSection(pathname) &&
    !hasSupabaseSession(request)
  ) {
    if (pathname === "/") return rewriteToDoor(request);
    return NextResponse.redirect(
      new URL(gateRedirectTarget(pathname, request.nextUrl.search), request.url),
    );
  }

  // Admin dashboard gate runs first — its redirects should not carry the
  // HTML cache-control override (they're 307/308 redirects, not documents).
  if (pathname.startsWith("/admin")) {
    return guardAdmin(request);
  }

  // Everything else that matches the config below is an HTML document
  // navigation. Apply the Cache-Control override and pass through.
  return applyHtmlCacheControl(NextResponse.next());
}

export const config = {
  // Match:
  //   - /admin/*   — admin gate (redirects on failure, override on pass)
  //   - all HTML document navigations except /_next/*, /api/*, favicon,
  //     and anything with a file extension (images, fonts, static assets
  //     keep their existing long-lived cache headers).
  matcher: [
    "/admin/:path*",
    "/((?!api/|_next/|favicon.ico|.*\\..*).*)",
  ],
};
