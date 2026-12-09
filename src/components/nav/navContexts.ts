// Context-aware navigation model for Melori.
//
// DESIGN (agreed with Karl, backed by NN/g "local & contextual navigation"
// + a GPT-5.5 design review):
//   • The GLOBAL layer (M Hub, Search, top-level sections, Account) is
//     persistent and never swaps — that's the discoverability guardrail.
//   • This module powers only the LOCAL layer: a thin secondary bar that
//     shows ONLY the items relevant to the current page's context, so each
//     page sheds the clutter of unrelated menu items ("no dormant items")
//     WITHOUT the nav shape-shifting entirely.
//   • The center "M" is the HUB you return to in order to switch contexts.
//
// Every route below points at a route that actually exists in src/app.

import { CONNECT_NAV_ITEM } from "@/lib/socialNav";

export type NavItem = { label: string; href: string };

export type NavContextId =
  | "listening"
  | "community"
  | "artist"
  | "account"
  | "more"
  | "home";

export type NavContext = {
  id: NavContextId;
  /** Short label shown on the left of the local bar, e.g. "Listening". */
  label: string;
  /** Only these items render in the local bar for this context. */
  items: NavItem[];
};

// The ordered context table. `test` decides whether a given pathname belongs
// to this context. Order matters: the FIRST match wins, so more specific
// prefixes must come before broader ones.
const CONTEXT_TABLE: Array<{ ctx: NavContext; test: (path: string) => boolean }> = [
  {
    // COMMUNITY / LIVE — everything under /social/*.
    ctx: {
      id: "community",
      label: "Community",
      items: [
        { label: "Melori Mirror", href: "/social/mirror" },
        { label: "Radio", href: "/social/radio" },
        { label: "MM Spaces", href: "/social/spaces" },
        { label: "MM Faces", href: "/social/live" },
        { label: "MM Auditions", href: "/social/auditions" },
        // MM Talent (Karl, 9 Dec 2026): creator badges + The Drop.
        { label: "MM Talent", href: "/social/talent" },
        { label: "Comments", href: "/social/community" },
        // Social video clips (distinct from music Videos under /video). Was
        // orphaned — reachable only from the mobile launcher — so surface it
        // in the Community rail too.
        { label: "Clips", href: "/social/video" },
      ],
    },
    test: (p) => p.startsWith("/social"),
  },
  {
    // ARTIST / CREATOR — onboarding + creator tools. Includes action-oriented
    // items (Upload) so the creator context isn't purely informational.
    ctx: {
      id: "artist",
      label: "For Artists",
      items: [
        { label: "Current Artists", href: "/artists" },
        { label: "Artist Studio", href: "/studio" },
        // Karl, 2026-10-02: a Books link under Artist Studio, on every profile
        // page. Listed here because this bar renders on every /artists/* page.
        { label: "Books", href: "/books" },
        { label: "Upload", href: "/upload" },
      ],
    },
    test: (p) =>
      p.startsWith("/artists") ||
      p.startsWith("/studio") ||
      p.startsWith("/books") ||
      p.startsWith("/upload"),
  },
  {
    // ACCOUNT — dashboard, settings, admin. Membership was removed with the
    // paid tiers on 2026-09-08; /membership only redirects home, so it is not
    // listed (it sent members "searching for what is not there").
    ctx: {
      id: "account",
      label: "Account",
      items: [
        { label: "Dashboard", href: "/dashboard" },
        { label: "Settings", href: "/settings" },
      ],
    },
    test: (p) =>
      p.startsWith("/dashboard") ||
      p.startsWith("/settings") ||
      p.startsWith("/admin"),
  },
  {
    // MORE — was "About" (mission + informational + support). Renamed because
    // the group now also carries destinations that aren't brand pages: Melori
    // Connect lives here. Unlike the Social group, this one has no four-item
    // cap, which is exactly why Connect fits.
    ctx: {
      id: "more",
      label: "More",
      items: [
        // Connect first: it's a destination, not a brand page, and it's the
        // reason someone opens More rather than the footer.
        CONNECT_NAV_ITEM,
        // Karl's profile carries the mission since 2026-10-17.
        { label: "Karl Ray", href: "/karlray" },
        { label: "Links", href: "/links" },
        { label: "Support", href: "/support" },
        // Share the app, rate it, leave a comment (2026-12-03).
        { label: "Share & Feedback", href: "/share" },
        // /studio, not /register: every account can upload now, so a member
        // lands in the Studio, and a signed-out visitor is sent to the door.
        { label: "Become an Artist", href: "/studio" },
      ],
    },
    // NOTE: /social/connect is NOT tested here — the community context above
    // matches every /social/* path first, so a member browsing Connect keeps
    // the Community rail (Mirror / Faces / Spaces / Cinema) they arrived with.
    test: (p) =>
      p.startsWith("/karlray") ||
      p.startsWith("/links") ||
      p.startsWith("/support") ||
      p.startsWith("/share") ||
      p.startsWith("/privacy") ||
      p.startsWith("/terms"),
  },
  {
    // LISTENING — music, albums, singles, videos, featured artist, store.
    // This is the broadest catch-all for the content side of the app, so it
    // sits last among the "real" contexts.
    ctx: {
      id: "listening",
      label: "Listening",
      items: [
        { label: "All Music", href: "/music" },
        // Point at the music catalog's album filter, NOT /albums — /albums has
        // only a [slug] detail route (no index page), so a bare /albums 404s
        // (and Next prefetch surfaced it as a console 404 on every Listening
        // page). This matches the Header's Discover -> Albums target.
        { label: "Albums", href: "/music?type=album" },
        { label: "Singles", href: "/music?type=single" },
        { label: "Videos", href: "/video" },
        { label: "Featured Artist", href: "/featured-artist" },
      ],
    },
    test: (p) =>
      p.startsWith("/music") ||
      p.startsWith("/albums") ||
      p.startsWith("/video") ||
      p.startsWith("/featured-artist"),
  },
];

// Home / neutral pages get no local bar (nothing to disambiguate) — the
// global layer + M hub is enough there.
const HOME_CONTEXT: NavContext = {
  id: "home",
  label: "Home",
  items: [],
};

/**
 * Resolve the current pathname to its navigation context.
 * Returns the HOME context (empty local bar) when nothing matches.
 */
export function getNavContext(pathname: string | null | undefined): NavContext {
  if (!pathname) return HOME_CONTEXT;
  for (const { ctx, test } of CONTEXT_TABLE) {
    if (test(pathname)) return ctx;
  }
  return HOME_CONTEXT;
}
