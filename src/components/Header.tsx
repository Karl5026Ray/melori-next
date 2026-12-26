"use client";

import { SIGNUP_CTA } from "@/lib/signupCopy";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { signOutThisDevice } from "@/lib/authSession";
import { MIRROR_NAV_ITEM, SECOND_SENSE_NAV_ITEM, SOCIAL_NAV_ITEMS, isSocialNavCurrent } from "@/lib/socialNav";
import { UnreadMessagesBadge } from "@/components/social/messages/UnreadMessagesBadge";
import { radioHref } from "@/lib/radioLink";

type NavItem = { label: string; href: string };
type NavGroup = { label: string; items: NavItem[] };

// Left hamburger drawer = MINIMAL. All section nav (Social Tools, Photography,
// About) lives in the center "M" button menu (see MobileTabBar); music
// discovery lives in the explore/search surface.
//
// "Become a Member" used to live here as the one high-intent action for new
// visitors. It pointed at /membership, which sold a paid tier that no longer
// exists — music is free to every member — so it is gone. Signing up is the
// "Create a Profile" button already in the bar and in the drawer.
const navGroups: NavGroup[] = [];
const standaloneLinks: NavItem[] = [];

// Desktop top-bar dropdown menus. Karl's ask: surface the same apps that live
// in the center "M" menu (MobileTabBar) as top-bar dropdowns on desktop —
// Social, Radio, Photography, Profile. Radio/Profile are single destinations
// (no sub-items) so they render as plain links; Social & Photography mirror
// the M-menu categories as dropdowns. The Social list is the shared
// SOCIAL_NAV_ITEMS so the top bar, the profile action row and the M menu can't
// drift apart.
//
// Pricing and Book were removed with the rest of commerce: Photography is a
// portfolio of Karl's own work now, not a booking funnel. With those gone it
// was a dropdown whose two entries went to the same place, so Photography is a
// plain link straight to the galleries — one click, no menu. It renders beside
// Radio below rather than in the dropdown group map.

export default function Header() {
  const pathname = usePathname() ?? "";
  // DISABLED 2026-07-26: the unread-DM badge from #221 is the only part of that
  // PR that runs on every page for a signed-in member, and it was what broke
  // sign-in on iOS wrapper browsers — Header and MobileTabBar are BOTH mounted
  // in the root layout, so each signed-in page opened two Supabase Realtime
  // subscriptions on the same channel topic ("dm-unread-badge") and re-polled
  // /api/social/conversations/unread from both copies on every navigation.
  // Bisected against production builds: 8405e9c (pre-#221) signs in fine,
  // 2785ca4 (#221) does not. Messaging itself is untouched and still works at
  // /social/messages. Re-enable only behind a single shared subscription.
  const unreadMessages = 0;
  const [open, setOpen] = useState(false); // mobile menu
  const [openGroup, setOpenGroup] = useState<string | null>(null); // desktop dropdown
  const [openMobileGroup, setOpenMobileGroup] = useState<string | null>(null); // mobile accordion (one open at a time)
  const [accountOpen, setAccountOpen] = useState(false); // desktop account menu
  const [user, setUser] = useState<User | null>(null);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isArtist, setIsArtist] = useState(false);
  const navRef = useRef<HTMLElement>(null);

  // Edit Profile from anywhere: if already on the profile page the listener
  // opens the modal now; otherwise a one-shot flag opens it after navigating.
  function openEditProfile() {
    if (typeof window === "undefined") return;
    try {
      sessionStorage.setItem("melori:open-edit-profile", "1");
    } catch {
      /* storage disabled — the event below still covers the same page */
    }
    window.dispatchEvent(new CustomEvent("melori:open-edit-profile"));
    if (window.location.pathname !== "/social/profile") {
      window.location.href = "/social/profile";
    }
  }

  // Close desktop dropdowns on outside click / Escape.
  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenGroup(null);
        setAccountOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpenGroup(null);
        setAccountOpen(false);
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  // Navigating away closes whatever menu launched the navigation.
  useEffect(() => {
    setOpenGroup(null);
    setAccountOpen(false);
    setOpen(false);
  }, [pathname]);

  // Lock body scroll while the slide-in drawer is open so the page behind it
  // stays put (a contained off-canvas panel, not a page that keeps scrolling).
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  // Track Supabase auth state so the header can show Sign In vs. an account menu.
  useEffect(() => {
    let active = true;
    let mintedAdmin = false;

    async function loadProfile(u: User) {
      const { data } = await supabase
        .from("profiles")
        .select("role, display_name, full_name, username")
        .eq("id", u.id)
        .maybeSingle();
      if (!active) return;
      const role = (data as { role?: string } | null)?.role;
      const admin = role === "admin";
      setIsAdmin(admin);
      // Artist-only links (Dashboard). Artist Studio itself shows for everyone.
      setIsArtist(role === "artist" || admin);
      setDisplayName(
        (data as { display_name?: string; full_name?: string; username?: string } | null)
          ?.display_name ||
          (data as { full_name?: string } | null)?.full_name ||
          (data as { username?: string } | null)?.username ||
          u.email ||
          null
      );

      // Admins: silently exchange the Supabase token for the admin_session
      // cookie so the Admin link lands straight in the dashboard.
      if (admin && !mintedAdmin) {
        mintedAdmin = true;
        try {
          const { data: sess } = await supabase.auth.getSession();
          const token = sess.session?.access_token;
          if (token) {
            void fetch("/api/admin/session-from-supabase", {
              method: "POST",
              headers: { Authorization: `Bearer ${token}` },
              credentials: "include",
            }).catch(() => {});
          }
        } catch {
          /* ignore */
        }
      }
    }

    function applyUser(u: User | null) {
      setUser(u);
      if (u) {
        setDisplayName(u.email ?? null);
        void loadProfile(u);
      } else {
        setDisplayName(null);
        setIsAdmin(false);
        setIsArtist(false);
        mintedAdmin = false;
      }
    }

    supabase.auth.getSession().then(({ data }) => {
      if (active) applyUser(data.session?.user ?? null);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) applyUser(session?.user ?? null);
    });

    // Refresh Header display name whenever the user edits their profile in
    // the Social modal. Dispatched by EditProfileModal after a successful PATCH.
    const onProfileUpdated = (e: Event) => {
      const detail = (e as CustomEvent).detail as
        | { display_name?: string; full_name?: string; username?: string }
        | undefined;
      if (!detail || !active) return;
      setDisplayName(
        detail.display_name ||
          detail.full_name ||
          detail.username ||
          null,
      );
    };
    window.addEventListener("melori:profile-updated", onProfileUpdated);

    return () => {
      active = false;
      sub.subscription.unsubscribe();
      window.removeEventListener("melori:profile-updated", onProfileUpdated);
    };
  }, []);

  async function handleLogout() {
    await signOutThisDevice();
    window.location.href = "/";
  }

  return (
    <header className="sticky top-0 z-40 bg-brand-background/90 backdrop-blur border-b border-brand-border">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 relative h-16 flex items-center justify-between gap-3">
        {/* Left cluster: hamburger toggle FIRST, then the brand mark. The menu
           opens from the left, so its trigger lives on the left too. */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-nav"
            className="flex h-10 w-10 items-center justify-center rounded-md text-text-primary transition-colors hover:text-brand-primary md:hidden"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              className="h-6 w-6"
              aria-hidden
            >
              {open ? (
                <path d="M6 6l12 12M18 6L6 18" />
              ) : (
                <path d="M4 7h16M4 12h16M4 17h16" />
              )}
            </svg>
          </button>

          {/* Brand M — always a plain Home link on every screen size. On mobile
             the hamburger to its left opens the drawer; on desktop the top bar
             (incl. Sign In / Create a Profile) covers nav, so the logo is purely
             Home. */}
          <Link
            href="/"
            onClick={() => setOpen(false)}
            aria-label="MELORI MUSIC — Home"
            className="flex shrink-0 items-center gap-2 rounded-md transition-opacity hover:opacity-90"
          >
            <Image
              src="/logo/logo.png"
              alt=""
              width={36}
              height={36}
              priority
            />
            <span className="hidden sm:inline font-bold tracking-wide">
              MELORI MUSIC
            </span>
          </Link>
        </div>

        {/* Desktop bar: the account menu + primary CTAs stay visible; all section
           nav lives in the dropdowns below and the center M menu. */}
        <nav
          ref={navRef}
          className="hidden md:flex items-center gap-2 lg:gap-4 text-sm"
        >
          {/* ONE account menu (Karl, 2026-12-03): Profile and the name used to be
             two separate spots (name dropdown here, a lone "Profile" link at the
             far right). Now the button reads "Profile" with the name under it,
             sits first in the bar, and My Profile / Edit Profile live in the
             same list as Studio, Dashboard, Settings and Admin. */}
          {user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setAccountOpen((v) => !v)}
                aria-expanded={accountOpen}
                aria-haspopup="menu"
                className="flex max-w-[13rem] items-center gap-2 rounded-md border border-brand-border px-3 py-1 text-left text-text-primary transition-colors hover:text-brand-primary"
              >
                <span className="flex min-w-0 flex-col leading-tight">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-brand-primary">
                    Profile
                  </span>
                  <span className="truncate text-sm">{displayName ?? "Account"}</span>
                </span>
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                    accountOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden
                >
                  <path d="M6 9l6 6 6-6" strokeLinecap="round" />
                </svg>
              </button>
              {accountOpen && (
                <div role="menu" className="absolute left-0 z-50 mt-2 min-w-52 overflow-hidden rounded-lg border border-brand-border bg-brand-background shadow-xl">
                  <Link
                    href="/social/profile"
                    onClick={() => setAccountOpen(false)}
                    className="block px-4 py-2.5 font-medium text-text-primary transition-colors hover:bg-white/5 hover:text-brand-primary"
                  >
                    My Profile
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountOpen(false);
                      openEditProfile();
                    }}
                    className="block w-full px-4 py-2.5 text-left text-text-secondary transition-colors hover:bg-white/5 hover:text-brand-primary"
                  >
                    Edit Profile
                  </button>
                  <div className="border-t border-brand-border" />
                  {/* Artist Studio is open to every signed-in member (StudioGuard
                      only checks for a session, and new accounts are role
                      "free"), so its link is too. Dashboard stays artist-only. */}
                  <Link
                    href="/studio"
                    onClick={() => setAccountOpen(false)}
                    className="block px-4 py-2.5 text-text-secondary transition-colors hover:bg-white/5 hover:text-brand-primary"
                  >
                    Artist Studio
                  </Link>
                  {isArtist && (
                    <Link
                      href="/dashboard"
                      onClick={() => setAccountOpen(false)}
                      className="block px-4 py-2.5 text-text-secondary transition-colors hover:bg-white/5 hover:text-brand-primary"
                    >
                      Dashboard
                    </Link>
                  )}
                  <Link
                    href="/settings"
                    onClick={() => setAccountOpen(false)}
                    className="block px-4 py-2.5 text-text-secondary transition-colors hover:bg-white/5 hover:text-brand-primary"
                  >
                    Settings
                  </Link>
                  {isAdmin && (
                    <>
                      <Link
                        href="/my-artists"
                        onClick={() => setAccountOpen(false)}
                        className="block px-4 py-2.5 text-text-secondary transition-colors hover:bg-white/5 hover:text-brand-primary"
                      >
                        My Artists
                      </Link>
                      <Link
                        href="/admin/dashboard"
                        onClick={() => setAccountOpen(false)}
                        className="block px-4 py-2.5 text-text-secondary transition-colors hover:bg-white/5 hover:text-brand-primary"
                      >
                        Admin
                      </Link>
                      <Link
                        href="/admin/accounts"
                        onClick={() => setAccountOpen(false)}
                        className="block px-4 py-2.5 text-text-secondary transition-colors hover:bg-white/5 hover:text-brand-primary"
                      >
                        User Management
                      </Link>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setAccountOpen(false);
                      void handleLogout();
                    }}
                    className="block w-full border-t border-brand-border px-4 py-2.5 text-left text-text-secondary transition-colors hover:bg-white/5 hover:text-brand-primary"
                  >
                    Log Out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <Link
                href="/social/auth"
                className="rounded-md px-3 py-1.5 text-text-secondary transition-colors hover:text-brand-primary"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="rounded-md border border-brand-primary px-4 py-1.5 font-semibold text-brand-primary transition-colors hover:bg-brand-primary hover:text-black"
              >
                {SIGNUP_CTA}
              </Link>
            </>
          )}

          {/* The Melori Band logo opens the Books page — the desktop twin of
             the logo in the mobile "Go anywhere" launcher (Karl, 2026-10-03).
             Sits between MELORI MUSIC and the profile name. */}
          <Link
            href="/books"
            aria-label="The Melori Band books"
            className="shrink-0 rounded-lg transition-transform hover:scale-105 active:scale-95"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/melori-band-logo.svg"
              alt="The Melori Band"
              width={84}
              height={48}
              className="h-10 w-auto"
            />
          </Link>

          {/* Sitewide search (2026-11-27): the desktop twin of the tab bar's
             Explore magnifying glass. */}
          <Link
            href="/search"
            aria-label="Search Melori"
            title="Search"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-text-secondary transition-colors hover:text-brand-primary"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-5 w-5" aria-hidden strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
          </Link>

          {/* Melori Mirror is its own destination (it gave its Social slot to
             MM Auditions), so it gets a direct link, like the bar across the
             top of the M menu. */}
          <Link
            href={MIRROR_NAV_ITEM.href}
            aria-current={isSocialNavCurrent(pathname, MIRROR_NAV_ITEM.href) ? "page" : undefined}
            className={`rounded-md px-3 py-1.5 transition-colors hover:text-brand-primary ${
              isSocialNavCurrent(pathname, MIRROR_NAV_ITEM.href) ? "text-brand-primary" : "text-text-secondary"
            }`}
          >
            Mirror
          </Link>

          {/* Top-bar app dropdowns (desktop) mirroring the center M menu:
             Social ▾, Photography, Radio. Profile is the account menu at the start of the bar. */}
          {([
            { key: "Social", items: SOCIAL_NAV_ITEMS },
          ] as const).map(({ key, items }) => {
            const isOpen = openGroup === key;
            const groupCurrent = items.some((item) =>
              isSocialNavCurrent(pathname, item.href),
            );
            return (
              <div key={key} className="relative">
                <button
                  type="button"
                  onClick={() => setOpenGroup((g) => (g === key ? null : key))}
                  aria-expanded={isOpen}
                  aria-haspopup="menu"
                  aria-current={groupCurrent ? "page" : undefined}
                  className={`flex items-center gap-1 rounded-md px-3 py-1.5 transition-colors hover:text-brand-primary ${
                    groupCurrent ? "text-brand-primary" : "text-text-secondary"
                  }`}
                >
                  {key}
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    className={`h-3.5 w-3.5 transition-transform ${
                      isOpen ? "rotate-180" : ""
                    }`}
                    aria-hidden
                  >
                    <path d="M6 9l6 6 6-6" strokeLinecap="round" />
                  </svg>
                </button>
                {isOpen && (
                  <div
                    role="menu"
                    aria-label={key}
                    className="absolute left-0 mt-2 min-w-52 overflow-hidden rounded-lg border border-brand-border bg-brand-background shadow-xl"
                  >
                    {items.map((item) => {
                      const current = isSocialNavCurrent(pathname, item.href);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          role="menuitem"
                          onClick={() => setOpenGroup(null)}
                          aria-current={current ? "page" : undefined}
                          className={`block px-4 py-2.5 transition-colors hover:bg-white/5 hover:text-brand-primary ${
                            current
                              ? "bg-white/5 font-medium text-brand-primary"
                              : "text-text-secondary"
                          }`}
                        >
                          {item.label}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {/* Photography is the one surface deliberately left public: it is
             Karl's own advertising. Straight to the work, no intermediate
             menu. */}
          <Link
            href="/gallery"
            aria-current={pathname.startsWith("/gallery") ? "page" : undefined}
            className={`rounded-md px-3 py-1.5 transition-colors hover:text-brand-primary ${
              pathname.startsWith("/gallery")
                ? "text-brand-primary"
                : "text-text-secondary"
            }`}
          >
            Photography
          </Link>

          <Link
            href={radioHref(Boolean(user))}
            className="rounded-md px-3 py-1.5 text-text-secondary transition-colors hover:text-brand-primary"
          >
            Radio
          </Link>

          {/* The free song checker: a static page, so a plain <a> (see
             SECOND_SENSE_NAV_ITEM). Hidden below xl, where it would wrap the sign-in buttons. */}
          <a
            href={SECOND_SENSE_NAV_ITEM.href}
            className="hidden whitespace-nowrap rounded-md px-3 py-1.5 text-text-secondary transition-colors hover:text-brand-primary xl:block"
          >
            {SECOND_SENSE_NAV_ITEM.label}
          </a>

          {user && (
            <Link
              href="/social/messages"
              className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-text-secondary transition-colors hover:text-brand-primary"
            >
              Messages
              <UnreadMessagesBadge count={unreadMessages} />
            </Link>
          )}

        </nav>
        {/* Hamburger toggle moved to the LEFT cluster (top of file), next to
           the brand mark, since the drawer opens from the left. */}
      </div>

      {/* Slide-in navigation drawer (left side).
         Karl's ask: one contained menu that slides in from the left over a dim
         backdrop — not a drop-down bolted under the header, and not two
         separate places to reach sections. The same drawer now drives ALL
         section nav on every screen size.
         - Backdrop scrim: dims + click-to-close the page behind it.
         - Panel: fixed to the LEFT edge, full height, slides in via translate-x.
         - Uses 100dvh so mobile URL-bar collapse doesn't misalign it.
         - Account/Log-In block pinned at the top; body below scrolls. */}
      {/* Backdrop */}
      <div
        onClick={() => setOpen(false)}
        aria-hidden
        className={`fixed inset-0 z-40 bg-black/60 backdrop-blur-sm transition-opacity duration-300 md:hidden ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      {/* Left drawer panel */}
      <nav
        id="mobile-nav"
        aria-label="Main menu"
        className={`fixed left-0 top-0 z-50 flex h-[100dvh] w-[84vw] max-w-sm flex-col border-r border-brand-border bg-brand-background shadow-2xl transition-transform duration-300 ease-out md:hidden ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Drawer header: brand + close button so the panel feels self-contained. */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-brand-border px-4">
          <Link
            href="/"
            onClick={() => setOpen(false)}
            aria-label="MELORI MUSIC — Home"
            className="flex items-center gap-2"
          >
            <Image src="/logo/logo.png" alt="" width={32} height={32} />
            <span className="font-bold tracking-wide">MELORI MUSIC</span>
          </Link>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close menu"
            className="flex h-9 w-9 items-center justify-center rounded-md text-text-primary transition-colors hover:text-brand-primary"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="h-5 w-5" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <div
          className="flex flex-1 flex-col overflow-y-auto overscroll-contain px-4 py-2"
          style={{
            paddingBottom: "calc(env(safe-area-inset-bottom) + 1rem)",
          }}
        >
            {/* Account / Sign In — pinned to the top of the drawer so it's
               visible immediately without scrolling. */}
            {user ? (
              <div className="pb-2 mb-1 border-b border-brand-border">
                <p className="truncate pt-3 pb-1 text-xs font-semibold uppercase tracking-wide text-text-secondary/60">
                  {displayName ?? "Account"}
                </p>
                {/* Every signed-in member can use Artist Studio — see above. */}
                <Link
                  href="/studio"
                  onClick={() => setOpen(false)}
                  className="block py-2.5 text-text-secondary transition-colors hover:text-brand-primary"
                >
                  Artist Studio
                </Link>
                {isArtist && (
                  <Link
                    href="/dashboard"
                    onClick={() => setOpen(false)}
                    className="block py-2.5 text-text-secondary transition-colors hover:text-brand-primary"
                  >
                    Dashboard
                  </Link>
                )}
                <Link
                  href="/social/profile"
                  onClick={() => setOpen(false)}
                  className="block py-2.5 text-text-secondary transition-colors hover:text-brand-primary"
                >
                  My profile
                </Link>
                {/* Edit Profile now lives here in the hamburger (moved off the
                    profile page's action row). It routes to the profile and
                    fires an event the profile page listens for to open the edit
                    modal — so it works from any page. */}
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    openEditProfile();
                  }}
                  className="block w-full py-2.5 text-left text-text-secondary transition-colors hover:text-brand-primary"
                >
                  Edit Profile
                </button>
                <Link
                  href="/settings"
                  onClick={() => setOpen(false)}
                  className="block py-2.5 text-text-secondary transition-colors hover:text-brand-primary"
                >
                  Settings
                </Link>
                {isAdmin && (
                  <>
                    <Link
                      href="/my-artists"
                      onClick={() => setOpen(false)}
                      className="block py-2.5 text-text-secondary transition-colors hover:text-brand-primary"
                    >
                      My Artists
                    </Link>
                    <Link
                      href="/admin/dashboard"
                      onClick={() => setOpen(false)}
                      className="block py-2.5 text-text-secondary transition-colors hover:text-brand-primary"
                    >
                      Admin
                    </Link>
                    <Link
                      href="/admin/accounts"
                      onClick={() => setOpen(false)}
                      className="block py-2.5 text-text-secondary transition-colors hover:text-brand-primary"
                    >
                      User Management
                    </Link>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    void handleLogout();
                  }}
                  className="block w-full py-2.5 text-left text-text-secondary transition-colors hover:text-brand-primary"
                >
                  Log Out
                </button>
              </div>
            ) : (
              <div className="pb-2 mb-1 border-b border-brand-border grid grid-cols-2 gap-2 pt-2">
                <Link
                  href="/social/auth"
                  onClick={() => setOpen(false)}
                  className="rounded-md border border-brand-border px-4 py-2.5 text-center font-semibold text-text-primary transition-colors hover:text-brand-primary"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  onClick={() => setOpen(false)}
                  className="rounded-md bg-brand-primary px-4 py-2.5 text-center font-semibold text-black transition-opacity hover:opacity-90"
                >
                  {SIGNUP_CTA}
                </Link>
              </div>
            )}

            {/* Nav groups as collapsible accordions. Collapsed by default so
               the drawer stays short; opening one closes any other (one open
               at a time). Reuses the desktop chevron-rotate pattern. */}
            {navGroups.map((group) => {
              const isOpen = openMobileGroup === group.label;
              return (
                <div key={group.label} className="border-b border-brand-border/60">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenMobileGroup((cur) =>
                        cur === group.label ? null : group.label
                      )
                    }
                    aria-expanded={isOpen}
                    className="flex w-full items-center justify-between py-3 text-left text-xs font-semibold uppercase tracking-wide text-text-secondary/60 transition-colors hover:text-brand-primary"
                  >
                    {group.label}
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      className={`h-4 w-4 transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                      aria-hidden
                    >
                      <path d="M6 9l6 6 6-6" strokeLinecap="round" />
                    </svg>
                  </button>
                  {isOpen && (
                    <div className="pb-2">
                      {group.items.map((item) => (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setOpen(false)}
                          className="block py-2.5 pl-3 text-text-secondary transition-colors hover:text-brand-primary"
                        >
                          {item.label}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {standaloneLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="py-3 text-text-secondary transition-colors hover:text-brand-primary"
              >
                {link.label}
              </Link>
            ))}
        </div>
      </nav>

    </header>
  );
}
