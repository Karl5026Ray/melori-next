"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { VideoCard } from "@/components/social/video/VideoCard";
import type { SocialVideo } from "@/types/social";
import {
  canClearManualNavigationGuard,
  getMirrorPlaybackEndAdvance,
  MANUAL_NAVIGATION_IDLE_MS,
  releaseManualNavigationGuard,
  refreshManualNavigationGuard,
  buildMirrorRenderList,
  shouldAppendMirrorCycle,
  type ManualNavigationGuard,
} from "@/lib/mirrorFeedNavigation";
import { Compass } from "lucide-react";
import { CommunityToggle } from "@/components/social/community/CommunityToggle";
import { authFetch } from "@/lib/authClient";

// Melori Mirror — the TikTok "For You"-style vertical feed.
//
// Motion design (reworked 2026-07-15 after a diagnosis + independent KIMI
// review of "moves funny" — twitchy, snap-back, wrong video):
//   - The "online now" ring row is the FIRST snap section but is NO LONGER a
//     nested vertical scroller. A nested `overflow-y` scroller inside a
//     scroll-snap container corrupts the snap algorithm (half-snap/jump). The
//     row now scrolls only horizontally; the section itself is a plain
//     full-height snap item that never scrolls vertically on its own.
//   - Active-card tracking is computed DETERMINISTICALLY from the container's
//     scrollTop (round(scrollTop / cardHeight)), throttled with rAF — instead
//     of a "set-only" IntersectionObserver that never cleared and let two
//     adjacent cards fight over activeIndex. This removes the observer→state
//     race that caused the twitch and the wrong video playing.
//   - Keyset infinite scroll via /api/mirror/feed (?cursor=created_at_id).
export default function MirrorFeed({
  initialVideos,
  initialCursor,
}: {
  initialVideos: SocialVideo[];
  initialCursor: string | null;
}) {
  const [videos, setVideos] = useState<SocialVideo[]>(initialVideos);
  const [cursor, setCursor] = useState<string | null>(initialCursor);
  const [loadingMore, setLoadingMore] = useState(false);
  // Start at 0 so the first video plays immediately on load (the scroller opens
  // on it). The scroll listener keeps this in sync as the user moves.
  const [activeIndex, setActiveIndex] = useState(0);
  // Endless scroll: once pagination is exhausted the loaded items are
  // re-rendered as additional cycles so swiping wraps instead of dead-ending.
  // This appends no data and issues no request -- see mirrorFeedNavigation.
  const [cycles, setCycles] = useState(1);

  const renderList = buildMirrorRenderList(videos, cycles);

  const containerRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  // Refs let a late media `ended` event verify that its card is still current
  // before moving the feed. That preserves a user's manual swipe/navigation.
  const videosRef = useRef(videos);
  const renderLengthRef = useRef(1);
  const activeIndexRef = useRef(activeIndex);
  const completionInFlightRef = useRef<string | null>(null);
  // Manual navigation is detected before React's state update commits. A
  // completion from the departing card must never win that race and pull the
  // viewer into an autoplay scroll they did not ask for.
  const manualNavigationRef = useRef<ManualNavigationGuard | null>(null);
  const manualNavigationTimerRef = useRef<number | null>(null);
  const automaticScrollTargetRef = useRef<number | null>(null);
  const pointerStartYRef = useRef<number | null>(null);
  // Card height the scroll position was last measured against. Turning the
  // phone changes it, and until the feed is re-anchored scrollTop / height
  // points at the wrong card.
  const pageHeightRef = useRef(0);

  useEffect(() => {
    videosRef.current = videos;
  }, [videos]);

  useEffect(() => {
    renderLengthRef.current = Math.max(1, renderList.length);
  }, [renderList.length]);

  useEffect(() => {
    activeIndexRef.current = activeIndex;
    // A fresh card may complete during the next trip through the feed. Keep
    // the previous completion latched only while its source card remains the
    // active one, so duplicate browser/iframe end events cannot chain-advance.
    if (renderList[activeIndex]?.item.id !== completionInFlightRef.current) {
      completionInFlightRef.current = null;
    }
  }, [activeIndex, renderList]);

  // Endless scroll: when pagination is exhausted and the viewer is within
  // MIRROR_RECYCLE_LOOKAHEAD cards of the end, append one more recycled cycle
  // of the SAME loaded items. Purely a render-list operation -- no fetch, no
  // mutation of `videos`, so keyset pagination and delete callbacks are
  // unaffected.
  useEffect(() => {
    if (
      shouldAppendMirrorCycle({
        cursor,
        baseCount: videos.length,
        renderedCount: renderList.length,
        activeIndex,
        cycles,
      })
    ) {
      setCycles((c) => c + 1);
    }
  }, [cursor, videos.length, renderList.length, activeIndex, cycles]);

  const clearManualNavigationTimer = useCallback(() => {
    if (manualNavigationTimerRef.current !== null) {
      clearTimeout(manualNavigationTimerRef.current);
      manualNavigationTimerRef.current = null;
    }
  }, []);

  const scheduleManualNavigationClear = useCallback(() => {
    const guard = manualNavigationRef.current;
    if (!guard) return;

    clearManualNavigationTimer();
    const expectedActivityAt = guard.lastActivityAt;
    manualNavigationTimerRef.current = window.setTimeout(() => {
      manualNavigationTimerRef.current = null;
      const current = manualNavigationRef.current;
      if (!current || current.lastActivityAt !== expectedActivityAt) return;
      if (canClearManualNavigationGuard(current, Date.now())) {
        manualNavigationRef.current = null;
      }
    }, MANUAL_NAVIGATION_IDLE_MS);
  }, [clearManualNavigationTimer]);

  const markManualNavigationIntent = useCallback((pointerActive?: boolean) => {
    manualNavigationRef.current = refreshManualNavigationGuard(
      manualNavigationRef.current,
      pointerActive,
      Date.now(),
    );
    // A direct touch/drag/wheel input supersedes any in-progress autoplay
    // animation immediately, before scroll-state effects run.
    automaticScrollTargetRef.current = null;
    scheduleManualNavigationClear();
  }, [scheduleManualNavigationClear]);

  const finishManualPointer = useCallback(() => {
    pointerStartYRef.current = null;
    const guard = manualNavigationRef.current;
    if (!guard) return;
    manualNavigationRef.current = releaseManualNavigationGuard(guard, Date.now());
    scheduleManualNavigationClear();
  }, [scheduleManualNavigationClear]);

  const clearSettledManualNavigation = useCallback(() => {
    const guard = manualNavigationRef.current;
    if (!guard || guard.pointerActive) return;
    clearManualNavigationTimer();
    manualNavigationRef.current = null;
  }, [clearManualNavigationTimer]);

  // Timers are intentionally ref-owned: media completion callbacks can outlive
  // a render, and this cleanup prevents a completed timer from changing guard
  // state after the feed unmounts.
  useEffect(() => clearManualNavigationTimer, [clearManualNavigationTimer]);

  // Advance inside the currently loaded sequence only. In particular, wrapping
  // from the last post to the first must not invoke pagination or duplicate any
  // items; loading more remains owned exclusively by the sentinel below.
  const handlePlaybackEnded = useCallback((videoId: string) => {
    const currentVideos = videosRef.current;
    const currentIndex = activeIndexRef.current;
    const container = containerRef.current;
    const advance = getMirrorPlaybackEndAdvance({
      videoId,
      activeVideoId: currentVideos[currentIndex % Math.max(1, currentVideos.length)]?.id,
      activeIndex: currentIndex,
      itemCount: renderLengthRef.current,
      pageHeight: container?.clientHeight ?? 0,
      manualNavigationInProgress: manualNavigationRef.current !== null,
      completionInFlightVideoId: completionInFlightRef.current,
    });
    if (!advance) return;

    // Set the ref synchronously before requesting the scroll. A browser can
    // emit more than one end-state message while the smooth wrap is beginning;
    // those duplicate signals then fail the current-card guard above.
    completionInFlightRef.current = videoId;
    automaticScrollTargetRef.current = advance.nextIndex;
    activeIndexRef.current = advance.nextIndex;
    setActiveIndex(advance.nextIndex);

    if (container && advance.scrollTop !== null) {
      container.scrollTo({ top: advance.scrollTop, behavior: "smooth" });
    }
  }, []);

  // Active-card tracking, computed deterministically from scroll position.
  //
  // The snap scroller now contains ONLY the video cards (the online-now strip
  // is a fixed header above it, not a snap page), and each card is exactly one
  // scroller-viewport tall, so the active index is simply:
  //   round(scrollTop / viewportHeight)
  // A single rAF-throttled passive scroll listener keeps this cheap and avoids
  // the multi-fire observer races that made the feed twitch.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const currentPage = () => {
      const vh = container.clientHeight || 1;
      if (pageHeightRef.current && pageHeightRef.current !== vh) {
        return activeIndexRef.current;
      }
      const page = Math.round(container.scrollTop / vh);
      return Math.max(0, Math.min(page, renderLengthRef.current - 1));
    };

    const synchronizeNavigationRef = () => {
      const clamped = currentPage();
      const automaticTarget = automaticScrollTargetRef.current;

      if (automaticTarget !== null) {
        if (clamped === automaticTarget) {
          automaticScrollTargetRef.current = null;
        }
        return;
      }

      if (clamped !== activeIndexRef.current) {
        markManualNavigationIntent();
        activeIndexRef.current = clamped;
      } else if (manualNavigationRef.current) {
        // A boundary wheel or snap-back can emit scroll without changing the
        // page. It is still manual activity, so extend the quiet-window guard.
        markManualNavigationIntent();
      }
    };

    const compute = () => {
      rafRef.current = null;
      const clamped = currentPage();

      // Do not let rAF samples from an automatic smooth scroll reactivate
      // intermediate/old cards. A genuine touch/drag/wheel clears this target
      // synchronously, so manual navigation continues through the normal path.
      if (automaticScrollTargetRef.current !== null) return;
      setActiveIndex((prev) => (prev === clamped ? prev : clamped));
    };

    const onScroll = () => {
      // This runs in the scroll event itself, not the later rAF state update.
      // It closes the stale-ended-event window during a manual swipe.
      synchronizeNavigationRef();
      if (rafRef.current != null) return;
      rafRef.current = requestAnimationFrame(compute);
    };
    const onScrollEnd = () => {
      // `scrollend` is the strongest available signal that momentum is over.
      // Browsers without it retain the conservative inactivity timer instead.
      clearSettledManualNavigation();
    };

    // Rotating the phone resizes every card. Put the one being watched back in
    // view so its video carries on instead of a neighbour starting.
    pageHeightRef.current = container.clientHeight;
    const resizeObserver = new ResizeObserver(() => {
      const height = container.clientHeight;
      if (!height || height === pageHeightRef.current) return;
      container.scrollTop = activeIndexRef.current * height;
      pageHeightRef.current = height;
    });
    resizeObserver.observe(container);

    container.addEventListener("scroll", onScroll, { passive: true });
    container.addEventListener("scrollend", onScrollEnd);
    // Compute once on mount / when the list length changes.
    compute();
    return () => {
      resizeObserver.disconnect();
      container.removeEventListener("scroll", onScroll);
      container.removeEventListener("scrollend", onScrollEnd);
      if (rafRef.current != null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [
    renderList.length,
    clearSettledManualNavigation,
    markManualNavigationIntent,
  ]);

  // Keyset infinite scroll — load the next page when the sentinel appears.
  const loadMore = useCallback(async () => {
    if (loadingMore || !cursor) return;
    setLoadingMore(true);
    try {
      const res = await authFetch(
        `/api/mirror/feed?cursor=${encodeURIComponent(cursor)}&limit=10`,
        { cache: "no-store" },
      );
      if (res.ok) {
        const data: { items?: SocialVideo[]; nextCursor?: string | null } =
          await res.json();
        setVideos((prev) => [...prev, ...(data.items ?? [])]);
        setCursor(data.nextCursor ?? null);
        // Genuinely new posts supersede any recycled cycles.
        setCycles(1);
      }
    } catch {
      /* transient — the sentinel will retry on next scroll */
    } finally {
      setLoadingMore(false);
    }
  }, [cursor, loadingMore]);

  useEffect(() => {
    const container = containerRef.current;
    const sentinel = sentinelRef.current;
    if (!container || !sentinel || !cursor) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) void loadMore();
      },
      { root: container, rootMargin: "600px" },
    );
    io.observe(sentinel);
    return () => io.disconnect();
  }, [cursor, loadMore]);

  return (
    // Outer column fills the visible viewport (100dvh minus the 4rem header).
    // Contains only the video snap-scroller now — the live-presence strip
    // moved to /social/messages. The scroller therefore opens directly on the
    // first video with no header row above it.
    <div
      // Fill the space BETWEEN the fixed header (top, 4rem) and the fixed
      // bottom chrome. `--mirror-bottom` is the shared tab-bar + default
      // floating-transport clearance on mobile and the full player height on
      // desktop, so a card remains wholly visible while `dvh` tracks URL-bar
      // collapse.
      className="mirror-viewport mirror-feed absolute inset-x-0 top-0 flex w-full flex-col bg-melori-void"
    >
      {/* Community lives INSIDE the Mirror now (moved off the side nav). The
          shared toggle pill on the top-left keeps the right edge clear for
          each card's mute toggle; z-30 sits above the video but below any
          modal. Renders on /social/community too so tapping there navigates
          back to Mirror — one pill, two-way toggle. */}
      <div className="mirror-landscape-hide">
        <CommunityToggle />
      </div>

      {videos.length === 0 ? (
        // Empty feed state (social_videos has no rows yet). Anchored to the
        // bottom of the viewport rather than centered so the copy doesn't
        // crowd the middle of the screen next to the transport controls.
        <div className="flex flex-1 flex-col items-center justify-end px-6 pb-10 text-center">
          <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-melori-elevated">
            <Compass className="h-10 w-10 text-melori-muted" />
          </div>
          <h3 className="mb-2 text-xl font-bold text-white">
            Mirror is warming up
          </h3>
          <p className="mb-6 max-w-sm text-melori-muted">
            Melori Mirror shows what&apos;s happening on Melori right now.
            Tap a ring above to join someone live, or post the first Mirror
            video.
          </p>
          <Link
            href="/social/video"
            className="rounded-xl bg-brand-primary px-5 py-2.5 font-semibold text-white transition-opacity hover:opacity-90"
          >
            Post the first video
          </Link>
        </div>
      ) : (
        // The snap scroller: only video cards, each exactly one scroller
        // viewport tall, so it opens on the first video and stops cleanly.
        <div
          ref={containerRef}
          className="video-snap hide-scrollbar min-h-0 flex-1 overflow-y-scroll"
          onPointerDown={(event) => {
            if (!event.isPrimary) return;
            pointerStartYRef.current = event.clientY;
            // No pointer capture here. Capturing on pointerdown retargets the
            // whole gesture to this scroller, so a plain tap's click lands on
            // the scroller instead of the button under the finger: the card's
            // sound, like, comment and share buttons never fired (Karl, 16 Nov
            // 2026: "the button on the Melori Band songs" did nothing).
          }}
          onPointerMove={(event) => {
            const startY = pointerStartYRef.current;
            if (
              event.isPrimary &&
              startY !== null &&
              Math.abs(event.clientY - startY) > 8
            ) {
              // Only a real swipe takes capture, so the release/cancel
              // lifecycle stays on this container when the swipe leaves its
              // bounds and pointerActive cannot latch. A tap never gets here.
              if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
                event.currentTarget.setPointerCapture(event.pointerId);
              }
              markManualNavigationIntent(true);
            }
          }}
          onPointerUp={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId);
            }
            finishManualPointer();
          }}
          onPointerCancel={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId);
            }
            finishManualPointer();
          }}
          onWheel={() => markManualNavigationIntent(false)}
        >
          {renderList.map(({ item: video, key }, index) => (
            <div
              key={key}
              data-index={index}
              className="mirror-video-item video-snap-item relative h-full w-full flex-shrink-0 overflow-hidden"
            >
              <VideoCard
                video={video}
                isActive={index === activeIndex}
                distance={Math.abs(index - activeIndex)}
                shouldLoop={renderList.length === 1}
                onPlaybackEnded={handlePlaybackEnded}
                onDeleted={(id) =>
                  setVideos((prev) => prev.filter((v) => v.id !== id))
                }
              />
            </div>
          ))}

          {cursor && <div ref={sentinelRef} className="h-4 w-full" />}
        </div>
      )}
    </div>
  );
}
