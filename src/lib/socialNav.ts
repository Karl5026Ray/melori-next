export type SocialNavItem = { label: string; href: string };

// Canonical contents of the "Social" nav menu, shared by every surface that
// renders it (desktop top bar, profile action row, mobile M menu) so the three
// can't drift apart. Messages is deliberately NOT here — it's a quick-press
// destination of its own.
//
// The group is capped at FOUR items: a 390x844 phone can't show a fifth without
// wrapping or shrinking the touch targets. Melori Mirror has its own entry
// (MIRROR_NAV_ITEM) outside the group.
//
// MM Auditions is hidden from every menu until there is a real casting to run
// (Karl, 26 Dec 2026). The rooms still work by direct link at /social/auditions;
// add the item back here and in MobileTabBar to bring it out again.
export const SOCIAL_NAV_ITEMS: SocialNavItem[] = [
  { label: "MM Faces", href: "/social/live" },
  { label: "MM Spaces", href: "/social/spaces" },
  { label: "MM Cinema", href: "/social/cinema" },
];

/**
 * MM Talent — creator badges + The Drop (Karl, 9 Dec 2026). Like Mirror it sits
 * outside the four-item Social group, so it doesn't break the phone layout.
 */
export const TALENT_NAV_ITEM: SocialNavItem = {
  label: "MM Talent",
  href: "/social/talent",
};

/**
 * Second Sense — the free song checker (Karl, 26 Dec 2026). It sits outside the
 * four-item Social group. The page is a static file (public/second-sense.html)
 * behind a rewrite, not an app route, so link to it with a plain <a>: a
 * client-side <Link> would first try to fetch it as a React page.
 */
export const SECOND_SENSE_NAV_ITEM: SocialNavItem = {
  label: "Second Sense",
  href: "/second-sense",
};

/** Melori Mirror — the For-you feed, its own destination outside the Social group. */
export const MIRROR_NAV_ITEM: SocialNavItem = {
  label: "Melori Mirror",
  href: "/social/mirror",
};

/** True when `href` is the current route (or an ancestor of it). */
export function isSocialNavCurrent(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(href + "/");
}
