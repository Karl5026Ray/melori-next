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

/** Pip's animated story, read from the books list so the link has one home. */
export function pipVideoUrl(): string | null {
  const pip = BOOK_SERIES.find((s) => s.id === "melori-band")?.books.find(
    (b) => b.title === "Pip Speaks Up",
  );
  return pip?.watch?.href ?? null;
}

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
  /** Replace with the RAH single cover or an album grid. */
  music: `${HF}/hf_20261202_193355_52e3b9a6-42d4-443d-9747-bfc646620234.png`,
  /** Backup only: the real radio cover is RADIO_COVER below. */
  radio: `${HF}/hf_20261202_193355_abedc372-675a-408a-8a7b-68637fbb7b7b.png`,
  /** Replace with a WOE chapter film still. */
  cinema: `${HF}/hf_20261202_193356_d8b8a1cf-9bfc-4923-a234-2fc9e2db5c8a.png`,
  /** Replace with a real MM Spaces room later (with consent). */
  liveRooms: `${HF}/hf_20261202_193355_7a809c39-a58c-4012-95d7-4c43f2c630d3.png`,
  /** Replace with a frame from the WOE Chapter 27 film. */
  woeFilm: `${HF}/hf_20261202_193356_2c6d8c3f-0665-4022-bb19-cb0ac5e1dfc9.png`,
} as const;

/** The Radio door: Karl and Jade, the hosts (Karl, 2 Dec 2026). Cropped from
 *  the Show 2 cover without the show number, so it fits every show. */
export const RADIO_COVER = "/radio/melori-radio-karl-jade.jpg";
