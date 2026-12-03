"use client";

// Audiobook samples (Karl, 2 Dec 2026: "I would love for the audio to play
// there while they look inside").
//
// A sample plays in Melori's ONE shared player, so it keeps going while the
// reader browses and stops only when they play a song, a show or the radio.
// It is queued as a "voice" track: a static file under /public that never
// touches the members-only stream routes or play counts, which is why a
// signed-out visitor can hear it.
//
// Browsers only start sound from a tap. So the tap itself starts the audio:
// the homepage card plays it and THEN moves to the book page with a soft
// navigation, which keeps the same page (and the same <audio>) alive.

import { useRouter } from "next/navigation";
import { Pause, Play } from "lucide-react";
import { hushShows } from "@/components/shows/ShowPlayer";
import { usePlayer, type PlayerTrack } from "@/components/player/PlayerProvider";
import { coverUrlFor, type Book } from "@/lib/books";

const APP_ORIGIN = "https://melorimusic.org";

export function sampleTrack(book: Book): PlayerTrack | null {
  if (!book.listen) return null;
  return {
    id: `sample:${book.listen.src}`,
    sourceType: "voice",
    src: book.listen.src,
    title: book.listen.title,
    artistName: "Karl Ray",
    coverUrl: coverUrlFor(book),
  };
}

function useSample(book: Book) {
  const player = usePlayer();
  const track = sampleTrack(book);
  const isThis = !!track && player.current?.id === track.id;
  const playing = isThis && player.isPlaying;
  const start = () => {
    if (!track) return;
    if (isThis) {
      if (!player.isPlaying) hushShows();
      player.togglePlay();
      return;
    }
    hushShows(); // the homepage radio card plays on its own <audio>
    player.unlockPlayback();
    player.playQueue([track], 0);
  };
  return { track, isThis, playing, start, player };
}

function fmt(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/** Under a book on /books: play/pause the sample, with time while it plays. */
export function BookListenButton({ book }: { book: Book }) {
  const { track, isThis, playing, start, player } = useSample(book);
  if (!track || !book.listen) return null;
  return (
    <button
      type="button"
      onClick={start}
      data-testid="book-listen"
      className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-semibold text-brand-primary hover:underline sm:text-xs"
      aria-label={playing ? `Pause ${book.listen.title}` : `Play ${book.listen.title}`}
    >
      {playing ? <Pause className="h-3.5 w-3.5" aria-hidden /> : <Play className="h-3.5 w-3.5" aria-hidden />}
      {book.listen.label}
      {isThis && (
        <span className="font-normal text-gray-400">
          {fmt(player.currentTime)} / {fmt(player.duration)}
        </span>
      )}
    </button>
  );
}

/**
 * The homepage "This week" card: the tap starts the sample, then opens the
 * book page while it plays. On melori.org (a different origin) a soft
 * navigation isn't possible, so it is a plain link there.
 */
export function SampleCardLink({
  book,
  href,
  className,
  children,
}: {
  book: Book;
  href: string;
  className?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { start, playing } = useSample(book);
  return (
    <a
      href={`${APP_ORIGIN}${href}`}
      className={className}
      data-testid="sample-card"
      onClick={(e) => {
        if (typeof window === "undefined" || window.location.origin !== APP_ORIGIN) return;
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        if (!playing) start();
        router.push(href);
      }}
    >
      {children}
    </a>
  );
}
