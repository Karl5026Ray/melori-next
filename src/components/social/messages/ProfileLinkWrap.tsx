"use client";

import Link from "next/link";
import type { ReactNode } from "react";

/** Where a member's profile lives. Null when we don't know their username yet. */
export function profileHref(username?: string | null): string | null {
  const u = username?.trim();
  return u ? `/social/profile/${encodeURIComponent(u)}` : null;
}

/**
 * Makes a member's picture and name in Messages open their profile.
 * Falls back to a plain wrapper while the username is still loading, so the
 * layout never jumps and nothing links to a broken page.
 */
export function ProfileLinkWrap({
  username,
  name,
  className = "",
  children,
}: {
  username?: string | null;
  name?: string | null;
  className?: string;
  children: ReactNode;
}) {
  const href = profileHref(username);
  if (!href) return <div className={className}>{children}</div>;
  return (
    <Link
      href={href}
      aria-label={`Open ${name || "this member"}'s profile`}
      className={`${className} rounded-lg transition hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-melori-purple`}
    >
      {children}
    </Link>
  );
}
