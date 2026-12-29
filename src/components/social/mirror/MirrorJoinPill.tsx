"use client";

import Link from "next/link";
import { useAuth } from "@/components/social/providers/AuthProvider";

// Melori Mirror is public (Karl, 2026-12-29: "Make Melori Mirror public until
// we have a following"). A signed-out visitor can watch and scroll, but the
// post button hides for them and liking or commenting sends them to sign in.
// This small pill is the one invitation they see: join free, come back here.
// Members never see it; nothing renders until the session check finishes, so
// a member's page does not flash it.
export default function MirrorJoinPill() {
  const { user, isLoading } = useAuth();
  if (isLoading || user) return null;

  return (
    // Same box as MirrorFeed's `.mirror-viewport` (see CreatePostButton), so
    // the pill sits at the top of the visible card. Pointer events pass
    // through the wrapper to the video underneath.
    <div className="mirror-viewport pointer-events-none absolute inset-x-0 top-0">
      <Link
        href={`/register?next=${encodeURIComponent("/social/mirror")}`}
        className="pointer-events-auto absolute top-3 left-1/2 -translate-x-1/2 z-[60] whitespace-nowrap rounded-full btn-primary px-4 py-2 text-sm font-semibold shadow-2xl shadow-melori-purple/40"
      >
        Join Melori free to like, comment and post
      </Link>
    </div>
  );
}
