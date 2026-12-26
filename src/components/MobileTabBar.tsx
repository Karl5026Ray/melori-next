"use client";

import { imgAt } from "@/lib/img";
import { SIGNUP_CTA } from "@/lib/signupCopy";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { isCinemaLiveRoomRoute } from "@/lib/cinemaRoomRoute";
import { isSpacesLiveRoomRoute } from "@/lib/spacesRoomRoute";
import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { UnreadMessagesBadge } from "@/components/social/messages/UnreadMessagesBadge";
import {
  AudioLines,
  Radio,
  RadioTower,
  Video,
  Sparkles,
  X,
  ChevronDown,
  UserPlus,
  Camera,
  Target,
  Users,
  Music,
  Clapperboard,
  HeartHandshake,
  Drama,
  Share2,
} from "lucide-react";
import { CONNECT_NAV_ITEM, MIRROR_NAV_ITEM, SECOND_SENSE_NAV_ITEM, TALENT_NAV_ITEM } from "@/lib/socialNav";
import { useNativeApp } from "@/hooks/useNativeApp";
import { isHiddenInNativeApp } from "@/lib/nativeHidden";
import { KARL_PROFILE_PATH, PORTFOLIO_URL } from "@/lib/karlray";
import { radioHref } from "@/lib/radioLink";

/**
 * Mobile bottom tab bar (thumb-zone navigation) whose center control is the
 * Melori "M" logo — the app's "Go anywhere" menu.
 *
 * Split of responsibilities (per Karl):
 *   - Left hamburger (Header) = MUSIC only.
 *   - Center M button (here)  = everything else, as fast button presses:
 *       Music, Artists, Radio, Melori Connect (direct), then the one
 *       navigation category:
 *         • Social       — MM Auditions, MM Faces, MM Spaces, MM Cinema
 *       Melori Mirror is not a tile: it is the thin translucent bar across the
 *       very top of the menu, above "Go anywhere" (Karl, 2026-10-11).
 *       then Photography, Sign up and Mission as direct tiles.
 *
 *     Signup was itself a category of four tier deep-links until /register
 *     stopped picking plans; it is now one tile to /register.
 *
 * - App Router: uses `usePathname()` from next/navigation.
 * - Brand colors only: active = brand-primary (#ff5500), inactive =
 *   text-secondary. Surface matches the audio player (brand-surface) so the two
 *   stacked bars read as one unit.
 * - Coexists with the always-visible AudioPlayer (player offset up by this
 *   bar's height on mobile). Hidden on md+ (desktop keeps the top Header).
 * - "You" is auth-aware: profile when logged in, sign-in when logged out.
 */

type Tab = {
  label: string;
  href: string;
  icon: React.ReactNode;
  matchPrefix?: string;
};

function HomeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-6 w-6" aria-hidden strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 11.5 12 4l9 7.5" />
      <path d="M5 10v10h14V10" />
    </svg>
  );
}
function ExploreIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-6 w-6" aria-hidden strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}
function ChatIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-6 w-6" aria-hidden strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 11.5a8.5 8.5 0 0 1-12.2 7.6L3 21l1.9-5.8A8.5 8.5 0 1 1 21 11.5Z" />
    </svg>
  );
}
function YouIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-6 w-6" aria-hidden strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.6-6 8-6s8 2 8 6" />
    </svg>
  );
}

export default function MobileTabBar() {
  const pathname = usePathname();
  const { isNative } = useNativeApp();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [openCat, setOpenCat] = useState<string | null>(null);

  // MM Faces live rooms are fullscreen takeovers with their own vertical
  // control rail (mic/cam/end/heart) anchored to the bottom-right. The mobile
  // tab bar previously sat over the bottom of the stage, eating space needed
  // for the composer and covering the End Live button on some devices. We
  // suppress rendering on any live-room route so the stage runs edge-to-edge.
  // Computed here so subsequent hooks still run in the same order every
  // render (rules-of-hooks) — the actual early-return happens below.
  const isLiveRoomRoute =
    !!pathname && /^\/social\/live\/[^/]+/.test(pathname);
  const isCinemaRoomRoute = isCinemaLiveRoomRoute(pathname);
  const isSpacesRoomRoute = isSpacesLiveRoomRoute(pathname);

  // The auth doors — create account, sign in, password reset and the OAuth
  // callback — are not the app. A signed-out visitor was being handed
  // Home / Explore / Chat / You and the M launcher underneath the signup form:
  // destinations they cannot reach, each one a tap that abandons the signup.
  const isAuthDoorRoute =
    !!pathname &&
    (pathname === "/register" ||
      pathname.startsWith("/social/auth") ||
      pathname.startsWith("/auth/") ||
      pathname.startsWith("/reset-password"));

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) setUser(data.session?.user ?? null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      if (active) setUser(session?.user ?? null);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  // Close the launcher (and any expanded category) whenever we navigate.
  useEffect(() => {
    setLauncherOpen(false);
    setOpenCat(null);
  }, [pathname]);

  // Lock body scroll while the sheet is open. On close we always CLEAR the
  // lock (restore to "") rather than to a captured previous value — capturing
  // a stale "hidden" (e.g. if another overlay had locked scroll) used to leave
  // the page permanently unscrollable, which reads as a frozen screen.
  useEffect(() => {
    if (!launcherOpen) return;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [launcherOpen]);

  const tabs: Tab[] = [
    { label: "Home", href: "/", icon: <HomeIcon /> },
    // Explore is a magnifying glass, so it opens search (2026-11-27); the full
    // catalog is one tap away from there and in the M menu.
    { label: "Explore", href: "/search", icon: <ExploreIcon />, matchPrefix: "/search" },
    // center M-logo launcher sits here
    { label: "Chat", href: "/social/messages", icon: <ChatIcon />, matchPrefix: "/social/messages" },
    {
      label: "You",
      href: user ? "/social/profile" : "/social/auth",
      icon: <YouIcon />,
      matchPrefix: user ? "/social/profile" : "/social/auth",
    },
  ];

  type LaunchItem = {
    label: string;
    href: string;
    icon: React.ReactNode;
    desc: string;
    soon?: boolean;
    badge?: number;
  };
  type LaunchCat = { label: string; icon: React.ReactNode; items: LaunchItem[] };

  // Direct quick-press buttons: Messages stays in the large bottom tab. This
  // tile is intentionally Melori Connect, moved out of More per mobile IA.
  //
  // Home occupies the final slot, alongside Music and Connect.
  //
  // Music took the freed space. A Home tile went in beside it and came straight
  // back out (Karl: "I want to remove HOME from the M menu... it is the same as
  // the music tab") — the bottom tab bar already has Home one thumb-press away,
  // and a second one inside a menu that covers the screen bought nothing.
  const quickLinks: LaunchItem[] = [
    {
      label: "Music",
      href: "/music",
      icon: <Music className="h-5 w-5" />,
      desc: "The full catalog",
    },
    // MM Talent took the Artists slot for members (Karl, 9 Dec 2026); the
    // artists now sit at the bottom of the MM Talent page, one scroll away.
    // MM Talent is members-only, so signed-out visitors keep the public
    // Artists directory here instead of hitting the sign-up wall.
    user
      ? {
          label: TALENT_NAV_ITEM.label,
          href: TALENT_NAV_ITEM.href,
          icon: <Users className="h-5 w-5" />,
          desc: "Creators & The Drop",
        }
      : {
          label: "Artists",
          href: "/artists",
          icon: <Users className="h-5 w-5" />,
          desc: "Browse artists",
        },
    {
      label: "Radio",
      href: radioHref(Boolean(user)),
      icon: <Radio className="h-5 w-5" />,
      desc: "Non-stop mix",
    },
    {
      label: CONNECT_NAV_ITEM.label,
      href: CONNECT_NAV_ITEM.href,
      icon: <HeartHandshake className="h-5 w-5" />,
      desc: "Match on music",
    },
  ];

  // Inside the native app, web-only destinations (Melori Connect — see
  // src/lib/nativeHidden.ts) drop out of the row; the grid narrows to three
  // so there's no empty slot.
  const visibleQuickLinks = isNative
    ? quickLinks.filter((l) => !isHiddenInNativeApp(l.href))
    : quickLinks;

  // Expandable categories — each opens its own list of fast button presses.
  const categories: LaunchCat[] = [
    {
      // Mirrors SOCIAL_NAV_ITEMS (see src/lib/socialNav.ts) with icons/blurbs.
      label: "Social",
      icon: <Sparkles className="h-5 w-5" />,
      items: [
        { label: "MM Auditions", href: "/social/auditions", icon: <Drama className="h-5 w-5" />, desc: "Table reads & auditions" },
        { label: "MM Faces", href: "/social/live", icon: <Video className="h-5 w-5" />, desc: "Live video" },
        { label: "MM Spaces", href: "/social/spaces", icon: <RadioTower className="h-5 w-5" />, desc: "Live audio rooms" },
        { label: "MM Cinema", href: "/social/cinema", icon: <Clapperboard className="h-5 w-5" />, desc: "Premieres & screenings" },
      ],
    },
  ];

  // Signup used to be a category of four tier deep-links feeding a plan picker
  // on /register. /register no longer picks plans — it creates the account — so
  // the fan-out had nothing left to fan out to, and four buttons that all
  // landed on the same form read as a paywall on the way in. One tile, one
  // destination. There are no plans now; every account is the same account.
  const signupLink: LaunchItem = {
    label: SIGNUP_CTA,
    href: "/register",
    icon: <UserPlus className="h-5 w-5" />,
    desc: "Free, in under a minute",
  };

  // Photography was a category holding two tiles that both opened the
  // galleries. It is a destination, not a category, so it is a direct tile —
  // one press from the menu to Karl's work, which is the one surface
  // deliberately left public.
  const photographyLink: LaunchItem = {
    label: "Photography",
    // Straight to the photos, not the index of folders (Karl, 2026-10-17).
    href: PORTFOLIO_URL,
    icon: <Camera className="h-5 w-5" />,
    desc: "Karl Ray Photography",
  };

  // Karl, 2026-10-17: his profile replaces the Mission tile, and the mission
  // statement now lives on that page (/karlray#mission).
  const karlLink: LaunchItem = {
    label: "Karl Ray",
    href: KARL_PROFILE_PATH,
    icon: <Target className="h-5 w-5" />,
    desc: "Founder · books, music, photos",
  };

  function isActive(tab: Tab): boolean {
    if (tab.href === "/") return pathname === "/";
    if (tab.matchPrefix) return pathname.startsWith(tab.matchPrefix);
    return pathname === tab.href;
  }

  // Two tabs, then the center launcher, then two tabs.
  const left = tabs.slice(0, 2);
  const right = tabs.slice(2);

  // Suppress the tab bar only for opened, fullscreen room routes. Cinema's
  // listing and creation pages keep normal navigation.
  if (isLiveRoomRoute || isCinemaRoomRoute || isSpacesRoomRoute || isAuthDoorRoute) return null;

  return (
    <>
      {/* Launcher bottom sheet */}
      {launcherOpen && (
        <div className="md:hidden fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label="Navigate">
          <button
            aria-label="Close menu"
            onClick={() => setLauncherOpen(false)}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          />
          {/* pb leaves room for the bottom tab bar (h-14 = 56px) which now
             floats above this sheet, so sheet content never hides behind it. */}
          <div className="absolute inset-x-0 bottom-0 rounded-t-3xl border-t border-brand-border bg-brand-surface p-5 pb-[calc(3.5rem+env(safe-area-inset-bottom)+1rem)] shadow-2xl animate-[sheetUp_.22s_ease-out]">
            {(() => {
              // Which category (if any) is currently showing. When set, the
              // section is REPLACED by that category's item buttons — no
              // dropdown, no push-down. The M button (and the header back
              // control) return to the top-level screen.
              const activeCat = categories.find((c) => c.label === openCat) || null;

              // Renders one tile button (shared by every screen so all buttons
              // look identical to Profile/Radio).
              const renderTile = (l: LaunchItem) => {
                // "/" needs an exact match. startsWith("/") is true for every
                // path, so a prefix test would light the Home tile up on every
                // page in the app — and light it up alongside whichever tile is
                // genuinely active. isActive() below already special-cases the
                // root for the bottom tabs; this is the same rule for tiles.
                const target = l.href.split("?")[0];
                const active =
                  !l.soon &&
                  l.href !== "#" &&
                  (target === "/" ? pathname === "/" : pathname.startsWith(target));
                const inner = (
                  <>
                    <span
                      className={`relative flex h-9 w-9 items-center justify-center rounded-full ${
                        active ? "bg-brand-primary text-white" : "bg-brand-muted text-brand-primary"
                      }`}
                    >
                      {l.icon}
                      {!!l.badge && (
                        <UnreadMessagesBadge
                          count={l.badge}
                          className="absolute -right-1 -top-1 border border-brand-surface"
                        />
                      )}
                    </span>
                    <span className="text-[11px] font-semibold leading-tight text-text-primary">
                      {l.label}
                    </span>
                    {l.soon && (
                      <span className="text-[9px] font-semibold uppercase tracking-wide text-brand-primary">
                        Soon
                      </span>
                    )}
                  </>
                );
                if (l.soon) {
                  return (
                    <span
                      key={l.label}
                      title="Coming soon"
                      aria-disabled="true"
                      className="flex cursor-not-allowed flex-col items-center gap-1.5 rounded-xl border border-brand-border bg-white/[0.02] px-1 py-2.5 text-center opacity-60"
                    >
                      {inner}
                    </span>
                  );
                }
                return (
                  <Link
                    key={l.label}
                    href={l.href}
                    onClick={() => setLauncherOpen(false)}
                    title={l.desc}
                    className={`flex flex-col items-center gap-1.5 rounded-xl border px-1 py-2.5 text-center transition-colors ${
                      active
                        ? "border-brand-primary bg-brand-primary/10"
                        : "border-brand-border bg-white/[0.03] hover:border-brand-primary"
                    }`}
                  >
                    {inner}
                  </Link>
                );
              };

              // A category tile (top level) that swaps the view instead of
              // navigating — styled exactly like the other tiles.
              const renderCatTile = (cat: LaunchCat) => (
                <button
                  key={cat.label}
                  type="button"
                  onClick={() => setOpenCat(cat.label)}
                  aria-label={`${cat.label} — more inside`}
                  className="relative flex flex-col items-center gap-1.5 rounded-xl border border-brand-border bg-white/[0.03] px-1 py-2.5 text-center transition-colors hover:border-brand-primary"
                >
                  {/* Indicator that this tile opens more inside */}
                  <span
                    aria-hidden="true"
                    className="absolute right-1.5 top-1 text-sm font-bold leading-none text-brand-primary"
                  >
                    *
                  </span>
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-muted text-brand-primary">
                    {cat.icon}
                  </span>
                  <span className="text-[11px] font-semibold leading-tight text-text-primary">
                    {cat.label}
                  </span>
                </button>
              );

              return (
                <>
                  <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-brand-muted" />
                  {/* Melori Mirror: its own destination, a thin translucent bar
                      straight across the top, above Go anywhere and the
                      Melori Band (Karl, 2026-10-11). Top level only, so a
                      category screen keeps its back button + title header. */}
                  {!activeCat && (
                    <Link
                      href={MIRROR_NAV_ITEM.href}
                      onClick={() => setLauncherOpen(false)}
                      className="mb-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-4 py-2 text-sm font-semibold tracking-wide text-text-primary backdrop-blur-md transition-colors hover:bg-white/10 active:bg-white/15"
                    >
                      <Sparkles className="h-4 w-4 text-brand-primary" aria-hidden />
                      {MIRROR_NAV_ITEM.label}
                    </Link>
                  )}
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {activeCat ? (
                        <button
                          type="button"
                          aria-label="Back"
                          onClick={() => setOpenCat(null)}
                          className="flex h-8 w-8 items-center justify-center rounded-full text-text-secondary hover:bg-white/10"
                        >
                          <ChevronDown className="h-5 w-5 rotate-90" />
                        </button>
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={imgAt("/logo/logo.png", 128)} alt="" className="h-7 w-7 object-contain" />
                      )}
                      <span className="text-base font-bold text-text-primary">
                        {activeCat ? activeCat.label : "Go anywhere"}
                      </span>
                    </div>
                    {/* The Melori Band logo, across from "Go anywhere", opens
                        the Books page (Karl, 2026-10-02). Melori Band is the
                        platform's own band, so it gets its own colour here
                        instead of being a plain tile. Hidden inside a
                        category so the header stays a back button + title. */}
                    {!activeCat && (
                      <Link
                        href="/books"
                        onClick={() => setLauncherOpen(false)}
                        aria-label="The Melori Band books"
                        className="ml-auto mr-1 shrink-0 rounded-lg transition-transform active:scale-95 hover:scale-105"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src="/images/melori-band-logo.svg"
                          alt="The Melori Band"
                          width={84}
                          height={48}
                          className="h-12 w-auto"
                        />
                      </Link>
                    )}
                    <button
                      aria-label="Close"
                      onClick={() => setLauncherOpen(false)}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-text-secondary hover:bg-white/10"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  {/* Section body — REPLACED in place when a category is open. */}
                  <div className="max-h-[60vh] overflow-y-auto overscroll-contain pr-0.5">
                    {activeCat ? (
                      // Category screen: that category's item buttons.
                      <div className="grid grid-cols-4 gap-2">
                        {activeCat.items.map(renderTile)}
                      </div>
                    ) : (
                      // Top-level screen.
                      <>
                        {/* Four destinations, one full row. This was briefly
                            grid-cols-5 while a Home tile sat here; Home came
                            back out, so the row is four again and matches the
                            category row below it. */}
                        <div
                          className={`grid ${visibleQuickLinks.length === 3 ? "grid-cols-3" : "grid-cols-4"} gap-2`}
                        >
                          {visibleQuickLinks.map(renderTile)}
                        </div>
                        {/* Category buttons and the direct Mission link */}
                        <div className="mt-3 grid grid-cols-4 gap-2">
                          {categories.map(renderCatTile)}
                          {renderTile(photographyLink)}
                          {renderTile(signupLink)}
                          {renderTile(karlLink)}
                        </div>
                        {/* Second Sense, the free song checker (Karl,
                            2026-12-26). Both tile rows are full at four, so it
                            is one bar under them. Plain <a>: see
                            SECOND_SENSE_NAV_ITEM. */}
                        <a
                          href={SECOND_SENSE_NAV_ITEM.href}
                          onClick={() => setLauncherOpen(false)}
                          className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-brand-border bg-white/[0.03] px-4 py-2 text-sm font-semibold text-text-primary transition-colors hover:border-brand-primary"
                        >
                          <AudioLines className="h-4 w-4 shrink-0 text-brand-primary" aria-hidden />
                          <span>
                            {SECOND_SENSE_NAV_ITEM.label}
                            <span className="font-normal text-text-secondary"> · Check your song free</span>
                          </span>
                        </a>
                      </>
                    )}
                  </div>

                  {/* Primary actions (shown on the top-level screen only) */}
                  {!activeCat && (
                    <div className="mt-5">
                      <button
                        onClick={() => {
                          setLauncherOpen(false);
                          router.push("/social/live");
                        }}
                        className="flex w-full items-center justify-center gap-2 rounded-full bg-brand-primary px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-brand-primary-dark"
                      >
                        <Video className="h-4 w-4" />
                        Go Live
                      </button>
                      {/* Share the app, rate it, leave a comment (Karl,
                          2026-12-03). A quiet secondary link under the one
                          primary action, so it never competes with Go Live
                          and the tile grid above keeps its shape. */}
                      <Link
                        href="/share"
                        onClick={() => setLauncherOpen(false)}
                        className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-brand-border px-4 py-2.5 text-sm font-semibold text-text-primary transition-colors hover:bg-white/5"
                      >
                        <Share2 className="h-4 w-4 text-brand-primary" aria-hidden />
                        Share &amp; rate Melori
                      </Link>
                    </div>
                  )}

                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* z-[70] keeps this bar (and its center M) ABOVE the launcher overlay
         (z-[60]) so the M always toggles the sheet closed. Previously the open
         sheet covered the M, so tapping it did nothing — the screen felt
         frozen and the only exit was the backdrop or X. */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-[70] border-t border-brand-border bg-brand-surface/95 backdrop-blur"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        aria-label="Primary"
      >
        <div className="mx-auto flex h-14 max-w-lg items-stretch justify-around">
          {left.map((tab) => {
            const active = isActive(tab);
            return (
              <Link
                key={tab.label}
                href={tab.href}
                aria-label={tab.label}
                aria-current={active ? "page" : undefined}
                className={`flex flex-1 flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? "text-brand-primary" : "text-text-secondary hover:text-brand-primary"
                }`}
              >
                {tab.icon}
                <span className="text-[10px] font-medium">{tab.label}</span>
              </Link>
            );
          })}

          {/* Center: Melori M logo launcher. Opening always starts at the
             top-level screen (reset openCat); the M toggles open/closed. */}
          <button
            onClick={() =>
              setLauncherOpen((o) => {
                setOpenCat(null);
                return !o;
              })
            }
            aria-label="Open navigation menu"
            aria-expanded={launcherOpen}
            className="flex flex-1 flex-col items-center justify-center gap-0.5"
          >
            <span
              className={`-mt-6 flex h-16 w-16 items-center justify-center rounded-full border-4 border-brand-surface bg-gradient-to-br from-brand-primary to-brand-accent shadow-lg transition-transform ${
                launcherOpen ? "scale-95" : "hover:scale-105"
              }`}
            >
              {launcherOpen ? (
                <X className="h-7 w-7 text-white" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={imgAt("/logo/logo.png", 128)} alt="" className="h-10 w-10 object-contain" />
              )}
            </span>
            <span className="text-[10px] font-medium text-text-secondary">Menu</span>
          </button>

          {right.map((tab) => {
            const active = isActive(tab);
            return (
              <Link
                key={tab.label}
                href={tab.href}
                aria-label={tab.label}
                aria-current={active ? "page" : undefined}
                className={`flex flex-1 flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? "text-brand-primary" : "text-text-secondary hover:text-brand-primary"
                }`}
              >
                {tab.icon}
                <span className="text-[10px] font-medium">{tab.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
