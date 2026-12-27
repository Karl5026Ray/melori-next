"use client";

// A book's film clip (Karl, 6 Dec 2026). Starting it hushes Melori's shared
// player and any show so two soundtracks never play over each other.

import { hushShows } from "@/components/shows/ShowPlayer";
import { usePlayer } from "@/components/player/PlayerProvider";
import type { Book } from "@/lib/books";

export function BookClip({
  book,
  preload = "metadata",
  className = "mt-6",
}: {
  book: Pick<Book, "clip">;
  preload?: "none" | "metadata";
  className?: string;
}) {
  const player = usePlayer();
  if (!book.clip) return null;
  return (
    <video
      id="trailer"
      data-testid="book-clip"
      src={book.clip.src}
      poster={book.clip.poster}
      controls
      playsInline
      preload={preload}
      aria-label={book.clip.label}
      onPlay={() => {
        hushShows();
        if (player.isPlaying) player.pause();
      }}
      className={`${className} scroll-mt-24 aspect-video w-full rounded-xl bg-black shadow-lg`}
    />
  );
}
