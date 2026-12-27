"use client";

// This week's single on the homepage plays for EVERYONE, signed in or not
// (Karl, 2 Dec 2026). It plays Karl's own sample cut, a static file under
// /public kept SEPARATE from the catalog master (the full song stays
// members-only in the Music section). The tap starts it in Melori's one shared
// player as a "voice" entry, so it keeps playing while the visitor scrolls.

import type { ReactNode } from "react";
import { Pause, Play } from "lucide-react";
import { hushShows } from "@/components/shows/ShowPlayer";
import { usePlayer, type PlayerTrack } from "@/components/player/PlayerProvider";

export function FeaturedSingleCard({
  title,
  artist,
  coverUrl,
  src,
  className,
  children,
}: {
  title: string;
  artist: string;
  coverUrl: string;
  /** The sample cut, from FEATURED_SAMPLES. */
  src: string;
  className?: string;
  children: ReactNode;
}) {
  const player = usePlayer();
  const track: PlayerTrack = {
    id: `featured:${title}`,
    sourceType: "voice",
    src,
    title: `${title} (sample)`,
    artistName: artist,
    coverUrl,
  };
  const isThis = player.current?.id === track.id;
  const playing = isThis && player.isPlaying;

  const onTap = () => {
    if (isThis) {
      if (!player.isPlaying) hushShows();
      player.togglePlay();
      return;
    }
    hushShows(); // the homepage radio card plays on its own <audio>
    player.unlockPlayback();
    player.playQueue([track], 0);
  };

  return (
    <button
      type="button"
      onClick={onTap}
      data-testid="door-featured-single"
      className={`${className ?? ""} relative flex flex-col justify-start text-left`}
    >
      {children}
      <span className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#c9a96e] text-[#0a0a0a] shadow-lg">
        {playing ? <Pause className="h-5 w-5" aria-hidden /> : <Play className="ml-0.5 h-5 w-5" aria-hidden />}
        {/* The button is named by its own text; this adds the action. */}
        <span className="sr-only">{playing ? "Pause" : "Play"}</span>
      </span>
    </button>
  );
}
