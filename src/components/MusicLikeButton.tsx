"use client";

import { useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { authReturnPath } from "@/lib/authReturn";
import { formatLikeCount } from "@/lib/musicLikes";
import { getLikeState, subscribeLike, toggleMusicLike } from "@/lib/musicLikesClient";

// The ♪ like button (Karl, 8 Dec 2026). A music note with the like count
// beside it; the number is hidden at zero so empty cards don't read "♪ 0".
// Liked = Melori orange (--brand-primary, #ff5500), the site's own accent, so
// it reads as "mine" against the grey of everything else. Signed-out
// visitors are sent to sign in and brought straight back.
//
// `itemKey` is the CatalogItem key ("release:12", "studio_album:<uuid>",
// "studio_track:<uuid>").
export default function MusicLikeButton({
  itemKey,
  title,
  size = "sm",
}: {
  itemKey: string;
  title: string;
  size?: "sm" | "lg";
}) {
  const router = useRouter();
  const state = useSyncExternalStore(
    (fn) => subscribeLike(itemKey, fn),
    () => getLikeState(itemKey),
    () => getLikeState(itemKey),
  );
  const count = formatLikeCount(state.count);

  async function onClick(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    const result = await toggleMusicLike(itemKey);
    if (result === "signin") {
      router.push(`/social/auth?next=${encodeURIComponent(authReturnPath())}`);
    }
  }

  const big = size === "lg";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={state.liked}
      aria-label={`${state.liked ? "Unlike" : "Like"} ${title}${count ? `, ${state.count} likes` : ""}`}
      title={state.liked ? "You like this" : "Like"}
      data-testid="music-like"
      className={[
        "inline-flex shrink-0 items-center gap-1 rounded-full border transition-colors",
        big ? "px-3 py-1.5 text-base" : "px-2 py-0.5 text-xs",
        state.liked
          ? "border-brand-primary bg-brand-primary/15 text-brand-primary"
          : "border-brand-border text-text-secondary hover:border-brand-primary hover:text-brand-primary",
      ].join(" ")}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        width={big ? 18 : 13}
        height={big ? 18 : 13}
        fill={state.liked ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth={state.liked ? 0 : 1.8}
        aria-hidden
      >
        <path d="M9 18.5a3 3 0 1 1-2-2.83V5.5l11-2.5v12a3 3 0 1 1-2-2.83V7.6l-7 1.6v9.3Z" />
      </svg>
      {count && <span className="tabular-nums font-medium">{count}</span>}
    </button>
  );
}
