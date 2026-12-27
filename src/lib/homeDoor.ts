// The new signed-out homepage (/platform, served at "/" for strangers).
// Karl's build list, 2 Dec 2026.
//
// Everything a stranger sees here is either read live (show, track count,
// creators, the portfolio photo) or derived from src/lib/books.ts (book count,
// covers, links). No typed-in numbers: "23 books" on the mockup was already
// wrong by five the day it was drawn.
//
// Client-safe: this file imports nothing server-only, so the counting helpers
// can be unit tested. The live reads live in homeDoor.server.ts.

import { BOOK_SERIES, bookUrlFor, coverUrlFor, type Book } from "@/lib/books";

/** Every book on /books that a reader can actually buy (live !== false). */
export function liveBookCount(series = BOOK_SERIES): number {
  return series.reduce(
    (n, s) => n + s.books.filter((b) => b.live !== false).length,
    0,
  );
}

export type HomeBook = { title: string; cover: string; href: string };

/** One book by series id + title, or null if it moved or lost its cover. */
export function homeBook(seriesId: string, title: string): HomeBook | null {
  const book: Book | undefined = BOOK_SERIES.find((s) => s.id === seriesId)?.books.find(
    (b) => b.title === title,
  );
  if (!book || book.live === false) return null;
  const cover = coverUrlFor(book);
  const href = bookUrlFor(book);
  return cover && href ? { title: book.title, cover, href } : null;
}

/** "Start here": the Plus One animated story (Karl, 26 Dec 2026), the full
 *  2560x1440 film in Melori's own storage, the same file as on Mirror. */
const STORE = "https://ouvovhwizsuhjxxmccex.supabase.co/storage/v1/object/public";
export const START_HERE = {
  seriesId: "say-it-out-loud",
  title: "Plus One",
  clip: {
    src: `${STORE}/social-videos/ad930dea-5192-48ed-b4ae-cfeefd43e01f/plus-one-say-it-out-loud-book-2-karl-ray-2560x1440.mp4`,
    poster: `${STORE}/covers/social/ad930dea-5192-48ed-b4ae-cfeefd43e01f/plus-one-say-it-out-loud-book-2-poster.jpg`,
    label: "Plus One: the animated story",
  },
} as const;

/** "1,234" — counts on the page are read live and can grow past 999. */
export function formatCount(n: number): string {
  return n.toLocaleString("en-US");
}

// Placeholder art made in Higgsfield (Karl, 2 Dec). Each one is swapped for a
// real image by changing ONE line here. The sandbox that built this page could
// not download them into /public, so they are served from Higgsfield's CDN for
// now; dropping files at /public/images/home/placeholder-<name>.png and
// pointing these at them is the planned follow-up.
const HF = "https://d8j0ntlcm91z4.cloudfront.net/user_3C824MA2Eop0x7WxaEvQsGgjPws";
export const HOME_PLACEHOLDERS = {
  /** Replace with a frame from the WOE Chapter 27 film. */
  woeFilm: `${HF}/hf_20261202_193356_2c6d8c3f-0665-4022-bb19-cb0ac5e1dfc9.png`,
} as const;

/** The Music door: covers by Karl and his artists, left to right (Karl's
 *  brief, 26 Dec 2026). Covers are read live from the catalog, so a re-covered
 *  album updates itself and an unpublished one drops out. RELAUNCH and School
 *  Day Jams are Studio albums, so their covers live in studio_albums. */
export const MUSIC_DOOR_ALBUMS = [
  { from: "releases", slug: "life-with-u", artist: "RAH" },
  { from: "releases", slug: "gloria-joy-rivers", artist: "Gloria Joy Rivers" },
  { from: "releases", slug: "cuffin-season", artist: "Karl Ray" },
  { from: "studio_albums", slug: "karl-ray-relaunch", artist: "Karl Ray" },
  { from: "releases", slug: "remade", artist: "KAIEL R" },
  { from: "releases", slug: "ride-the-wave", artist: "SHADAI" },
  { from: "studio_albums", slug: "school-day-jams", artist: "The Melori Band" },
] as const;

export type DoorAlbum = { slug: string; title: string; artist: string; cover: string };

/** Door photos (Karl, 26 Dec 2026), made in Higgsfield. The people are not
 *  members. */
export const DOOR_PHOTOS = {
  /** Karl and Jade, and Karl with his camera: the pictures Karl picked (Tyrone). */
  radio: "/images/home/jade-karl-radio.jpg",
  portrait: "/images/home/karl-camera.jpg",
  cinema: `${HF}/hf_20261227_013257_cb6a0dac-743f-475a-9798-680c19ee0bb6.png`,
  /** People listening on their phones; shown beside the sample Space screen. */
  listeners: [`${HF}/hf_20261227_001214_a50b0ddd-8952-4076-bf3d-f9bcf6f9e714.png`, `${HF}/hf_20261227_001532_61f2f593-e212-42d2-85bd-e13cbfd48ea1.png`, `${HF}/hf_20261227_001531_d3d66157-bf60-4821-ab48-daa6a5c83143.png`, `${HF}/hf_20261227_001533_7bdc6630-99c1-45ef-9d07-b8ca084e3487.png`],
} as const;

/** Sample cuts for the "New on Melori" single, by release slug. Karl's own
 *  cuts, kept apart from the members-only master. A single with no cut here
 *  links to its page instead, so the card can never play the wrong song. */
export const FEATURED_SAMPLES: Record<string, string> = {
  "life-with-u": "/audio/life-with-u-sample.mp3",
  "im-still-here": "/audio/im-still-here-sample.mp3",
};
