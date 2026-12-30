// Karl Ray's books, shown on /books.
//
// Melori sells nothing (see /mission). Each cover links out to the book's
// Amazon page, and Amazon handles the sale. Karl, 2026-10-03: no "Get it on
// Amazon" buttons — the cover IS the link, and the page doesn't advertise
// Amazon.
//
// HOW TO ADD OR FIX A BOOK
//   • `asin` is the 10-character code in the book's Amazon link
//     (amazon.com/dp/<ASIN>). The cover links there.
//   • `coverId` is the image code Amazon uses for the cover
//     (m.media-amazon.com/images/I/<coverId>.jpg). Copy it from the cover
//     image's address on the book's Amazon page.
//   • Set `live: false` for a book that isn't on Amazon yet. It shows under
//     "Coming next" with a title card and no link.
//
// Titles, subtitles and ASINs were read off Amazon's listing for Karl Ray on
// 2026-10-03.
//
// Covers link to the PAPERBACK once one is out (Karl, 2026-12-29); its page on
// Amazon offers the Kindle edition too. Still ebook-only here: Five Years From
// Now (paperback pending) and Without The Blacks, whose print edition costs far
// more than its ebook.

export type Book = {
  title: string;
  /** e.g. "Book 1" — shown as a small badge. */
  badge?: string;
  /**
   * What the book is, in the words a buyer would search ("A picture book for
   * shy kids about finding your voice"). Shown under the title and used in the
   * page title Google reads. Must be true of the book: no stuffing.
   */
  subject?: string;
  blurb?: string;
  asin?: string;
  /**
   * A full store link (e.g. Google Play Books) for a book that isn't on
   * Amazon. Used instead of the Amazon link when set.
   */
  url?: string;
  /**
   * A store link for the paperback, when the main link sells only the ebook.
   * The book page then shows a button for each format.
   */
  paperback?: { url: string; label: string };
  coverId?: string;
  /**
   * A cover hosted on Melori itself (a path under /public), used before Amazon
   * has a cover for the book. Takes priority over `coverId`.
   */
  coverSrc?: string;
  live?: boolean;
  /** A video of the book (read-along or animated story), linked under the cover. */
  watch?: { label: string; href: string };
  /**
   * An audiobook sample (a static file under /public), played in Melori's
   * shared player so it keeps going while the reader browses, until they play
   * something else (Karl, 2 Dec 2026).
   */
  listen?: { label: string; src: string; title: string };
  /**
   * A short film clip (a static file under /public) shown on the book's page
   * and the homepage card. Standard-edition scenes only, never 18+ material.
   */
  clip?: { src: string; poster: string; label: string };
};

export type BookSeries = {
  id: string;
  name: string;
  audience: string;
  description: string;
  books: Book[];
  /** Music that goes with the series, playing on Melori itself. */
  listen?: { line: string; href: string };
  /** A seasonal note shown on the shelf until `until` (ISO date, exclusive). */
  seasonal?: { line: string; until: string };
};

// Order is Karl's (2026-10-03; Was It Just Business? added after Without The
// Blacks 2026-10-17): The Melori Band is Melori's own band, so its
// collection leads; then Without The Blacks, Say It Out Loud, Right Before My
// Song, Denny, Hikari Discovers and WOE.
export const BOOK_SERIES: BookSeries[] = [
  {
    id: "melori-band",
    name: "The Melori Band",
    audience: "Picture books · ages 4–8",
    description:
      "Ten young musicians, one school band. Every book is a story about kindness, respect, and why school matters.",
    // 16 Nov 2026 (review): the band has its own album on Melori. Stated as
    // what it is (ten learning songs), not as one song per book — that pairing
    // doesn't exist and the page won't claim it.
    listen: {
      line: "Hear the band: School Day Jams, ten learning songs from The Melori Band, free on Melori.",
      href: "/music/album/school-day-jams",
    },
    seasonal: {
      line: "Christmas idea: give all ten. One book for every member of the band.",
      until: "2026-12-26",
    },
    books: [
      {
        title: "Pip Speaks Up",
        subject: "A picture book for shy kids about finding your voice",
        // Karl's own narration (2 Dec 2026: "I want the Pip with my voice").
        watch: { label: "Watch the animated story", href: "https://youtu.be/vWB5nN3beKk" },
        badge: "Book 1",
        blurb:
          "Pip carries the microphone but never sings. When the school's instruments break, he finds his voice.",
        asin: "B0HK65VHRR",
        coverId: "71P5rbHdu8L",
      },
      {
        title: "Luna and the Perfect Song",
        subject: "A picture book about learning from mistakes",
        badge: "Book 2",
        blurb: "A story about learning from mistakes.",
        asin: "B0HKCJSCMX",
        coverId: "71KHWor+LKL",
      },
      {
        title: "Bao and the Tough Look",
        subject: "A picture book about courage and family",
        badge: "Book 3",
        blurb: "A story about courage and family.",
        asin: "B0HKCSNB74",
        coverId: "71Wpw6wps-L",
      },
      {
        title: "Biscuit's Big Secret",
        subject: "A picture book about getting glasses and asking for help",
        badge: "Book 4",
        blurb: "A story about asking for help.",
        asin: "B0HKD4WDY3",
        coverId: "71mkt4uJmoL",
      },
      {
        title: "Fern's Five-String Guitar",
        subject: "A picture book about finding your own sound",
        badge: "Book 5",
        blurb: "A story about finding your own sound.",
        asin: "B0HKDF8653",
        coverId: "71zSm7llrmL",
      },
      {
        title: "Nix and the Missing Music",
        subject: "A picture book about fairness and finding the truth",
        badge: "Book 6",
        blurb: "A story about fairness and finding the truth.",
        asin: "B0HKVQST5V",
        coverId: "71z0lFzw95L",
      },
      {
        title: "Juno Skips Ahead",
        subject: "A picture book about patience and practice",
        badge: "Book 7",
        blurb: "A story about patience and practice.",
        asin: "B0HLZ3853Q",
        coverId: "91Pq-aC9wsL",
      },
      {
        title: "Clover's Big, Beautiful Hair",
        subject: "A picture book about loving your hair and yourself",
        badge: "Book 8",
        blurb: "A story about self-love and respect.",
        asin: "B0HRRYS88T",
        coverId: "91cNhjkJhrL",
      },
      {
        title: "Tempo Finds the Beat",
        subject: "A picture book about listening and teamwork",
        badge: "Book 9",
        blurb: "A story about listening and teamwork.",
        asin: "B0HRRTFBGW",
        coverId: "51e+s5kB2HL",
      },
      {
        title: "Roz and All Ten",
        subject: "A picture book about leadership and sharing",
        badge: "Book 10",
        blurb: "A story about leadership and sharing.",
        asin: "B0HSL7WJZ4",
        coverId: "51amB0TN7NL",
      },
    ],
  },
  {
    // Added 28 Dec 2026 (Karl: "make sure all of my books are on melori
    // books"). Its own shelf, so the picture books stay a set of ten.
    id: "melori-band-activity",
    name: "The Melori Band Activity Books",
    audience: "Activity books · ages 3–8",
    description:
      "Learn and color with Pip, Roz and the whole band.",
    books: [
      {
        title: "Study with the Band",
        subject: "A preschool workbook for ages 3–5",
        badge: "Workbook · ages 3–5",
        blurb: "A preschool workbook: letters, counting, sight words and tracing, with 104 activity pages.",
        asin: "B0HWD9VBWV",
        coverSrc: "/images/books/study-with-the-band.jpg",
      },
      {
        // Live on KDP since 29 Dec 2026.
        title: "The Melori Band Coloring Book",
        subject: "A music coloring book for kids ages 4–8",
        badge: "Coloring Book",
        blurb: "24 big, bold pictures of the whole band. Ages 4–8.",
        asin: "B0HY6CSTQ7",
        coverSrc: "/images/books/melori-band-coloring-book.jpg",
      },
    ],
  },
  {
    id: "without-the-blacks",
    name: "Without The Blacks",
    audience: "History · teens, adults & schools",
    description:
      "What Black people built, and how it made everyday life easier for everyone. A true history, all three volumes in one book. Facts only.",
    books: [
      {
        // The only edition for sale (Karl, 27 Dec 2026: "just leave the
        // complete"). Volumes 1–3 were unpublished on KDP; their old pages
        // redirect here (next.config.js). The title carries the series name
        // because a one-book series shows the title alone.
        title: "Without The Blacks: The Complete Edition",
        subject: "A Black history book about inventors and builders",
        badge: "Volumes 1–3",
        asin: "B0HNDQHMZT",
        coverId: "81CxMK6G4HL",
      },
    ],
  },
  {
    // Added 2026-10-17 (Karl). Cover hosted on Melori. 2026-10-26 (Karl): the
    // cover links to the PAPERBACK (ASIN B0HP8XX7VG, live on KDP), not the
    // Kindle eBook (B0HP8RQJMR).
    id: "was-it-just-business",
    name: "Was It Just Business?",
    audience: "History · adults",
    description:
      "Slavery, the American ledger, and the account that was never settled. Who got paid, and who answered for it.",
    books: [
      {
        title: "Was It Just Business?",
        subject: "A history book about slavery and its legacy in America",
        badge: "New",
        blurb: "Slavery, the American ledger, and the account that was never settled.",
        asin: "B0HP8XX7VG",
        coverSrc: "/images/books/was-it-just-business.jpg",
        // Chapter 1 read aloud (Karl, 6 Dec 2026), about 10 minutes.
        listen: {
          label: "Listen to Chapter 1",
          src: "/audio/wijb-ch1-sample.mp3",
          title: "Was It Just Business? — Chapter 1",
        },
      },
    ],
  },
  {
    id: "say-it-out-loud",
    name: "Say It Out Loud",
    audience: "Teen & young adult",
    description:
      "Five couples face real relationship problems and talk them through, with each other and not with outsiders. Every story ends with an answer.",
    books: [
      {
        title: "The Table",
        subject: "An illustrated teen love story about a family that disapproves",
        // Trailer (Karl, 8 Dec 2026): linked under "About this book" on /books.
        clip: {
          src: "/video/say-it-out-loud-the-table-trailer.mp4",
          poster: "/video/say-it-out-loud-the-table-trailer.jpg",
          label: "The Table: the trailer",
        },
        watch: { label: "Watch the read-along", href: "https://youtu.be/C7IEljl-KjE" },
        badge: "Book 1",
        blurb: "Tobi and Dae, and a family that doesn't approve.",
        asin: "B0HK89YRGN",
        coverId: "71E-b6QgnAL",
      },
      {
        title: "Plus One",
        subject: "An illustrated teen love story about jealousy and a best friend",
        // Trailer (Karl, 8 Dec 2026): linked under "About this book" on /books.
        clip: {
          src: "/video/say-it-out-loud-plus-one-trailer.mp4",
          poster: "/video/say-it-out-loud-plus-one-trailer.jpg",
          label: "Plus One: the trailer",
        },
        badge: "Book 2",
        blurb: "Kai and Sol, and the best friend who still calls her Sunny.",
        asin: "B0HQZR5TGZ",
        coverId: "81Q3SCxPEDL",
      },
      {
        // Added 2026-10-26.
        title: "The Difference",
        subject: "An illustrated teen love story about money",
        // Trailer (Karl, 8 Dec 2026): linked under "About this book" on /books.
        clip: {
          src: "/video/say-it-out-loud-the-difference-trailer.mp4",
          poster: "/video/say-it-out-loud-the-difference-trailer.jpg",
          label: "The Difference: the trailer",
        },
        badge: "Book 3",
        blurb: "Dre and Imani, and what money was doing to them.",
        asin: "B0HR4RJSQJ",
        coverId: "81jRAgwbtLL",
      },
      // Books 4–7 added 2026-11-08 (Karl). Covers
      // hosted on Melori (from Karl's Kindle cover files) until Amazon has
      // its own cover images to point at.
      {
        title: "Read Receipts",
        subject: "An illustrated teen love story about trust and texting",
        // Trailer (Karl, 8 Dec 2026): linked under "About this book" on /books.
        clip: {
          src: "/video/say-it-out-loud-read-receipts-trailer.mp4",
          poster: "/video/say-it-out-loud-read-receipts-trailer.jpg",
          label: "Read Receipts: the trailer",
        },
        badge: "Book 4",
        blurb: "Zion and Jas, and what's happening in their messages.",
        asin: "B0HV45ZQ9K",
        coverSrc: "/images/books/read-receipts.jpg",
      },
      {
        title: "The Post",
        subject: "An illustrated teen love story about a fight that went public",
        badge: "Book 5",
        blurb: "Rome and Nia, and a fight that went public.",
        asin: "B0HT8HYJS1",
        coverSrc: "/images/books/the-post.jpg",
      },
      {
        title: "The Break",
        subject: "An illustrated teen love story about taking a break",
        badge: "Book 6",
        blurb: "Kai and Sol, and what happened while they were apart.",
        asin: "B0HT8KZPJT",
        coverSrc: "/images/books/the-break.jpg",
      },
      {
        title: "First Try",
        subject: "An illustrated teen love story",
        badge: "Book 7",
        blurb: "Tobi and Dae are back.",
        asin: "B0HV44JZJ9",
        coverSrc: "/images/books/first-try.jpg",
      },
      // Books 8–10 (Karl, 6 Dec 2026).
      {
        title: "One Hour Ahead",
        subject: "An illustrated teen love story about long distance",
        badge: "Book 8",
        blurb: "Dre and Imani, a summer apart, and all the guessing.",
        asin: "B0HW231MP1",
        coverSrc: "/images/books/one-hour-ahead.jpg",
      },
      {
        title: "Blank Wall",
        subject: "An illustrated teen love story about an artist and his mural",
        badge: "Book 9",
        blurb: "Rome and Nia, and the morning his mural got painted over.",
        asin: "B0HY3MGHCN",
        coverSrc: "/images/books/blank-wall.jpg",
      },
      {
        title: "Five Years From Now",
        subject: "An illustrated teen love story about planning a future",
        badge: "Book 10",
        blurb: "Zion and Jas finally say their five years out loud.",
        asin: "B0HHKRDN55",
        coverSrc: "/images/books/five-years-from-now.jpg",
      },
    ],
  },
  {
    id: "right-before-my-song",
    name: "Right Before My Song",
    audience: "Nonfiction · stress & self-care",
    description:
      "A book about stress, from the one everybody calls: the strong one who takes care of everyone except themselves.",
    books: [
      {
        title: "Right Before My Song",
        subject: "A book about stress for the one who takes care of everyone",
        asin: "B0HKVBQ21F",
        coverId: "611H+xWS+WL",
      },
    ],
  },
  {
    // Added 2026-10-15 (Karl). Kindle eBook, pre-order until it releases on
    // October 21, 2026, Denzel's birthday.
    id: "denny",
    name: "Denny: Never Give Up",
    audience: "Memoir · tribute",
    // 16 Nov 2026: the review called this "the most moving pitch you own" and
    // the page never said it. Denzel's own book was never finished; his uncle,
    // Karl, finished it from Denzel's own words.
    description:
      "Denzel Maurice Henderson started telling his story and never got to finish it. His uncle, Karl Ray, finished it for him, from Denzel's own words: one day in his life, from the moment his eyes open until he goes to sleep. His motto: never give up.",
    books: [
      {
        title: "Denny: Never Give Up",
        subject: "A true story about never giving up",
        blurb: "One Day in the Life of Denzel Maurice Henderson.",
        asin: "B0HP8YKBPS",
        coverId: "71Jb+pOxWSL",
      },
    ],
  },
  {
    id: "hikari-discovers",
    name: "Hikari Discovers",
    audience: "Activity books · ages 3–5",
    description:
      "Hikari builds things, flies drones, and figures out how the world works, and brings your child along with friends Ada and Rafi.",
    books: [
      {
        title: "Hikari Discovers",
        subject: "A preschool workbook for ages 3–5",
        badge: "Workbook",
        asin: "B0HK3CLFHB",
        coverId: "71wl8VtQLlL",
      },
      {
        // Added 2026-10-15 (Karl).
        title: "How Things Work",
        subject: "A coloring book for ages 3–5 about how things work",
        badge: "Coloring Book",
        blurb: "A big coloring book: color Hikari and friends as they find out how things work.",
        asin: "B0HK539PD5",
        coverId: "71eXFgUhSTL",
      },
      {
        // Added 2026-11-08 (Karl). Hardcover, live since 2026-10-27. Cover is
        // the front panel of Karl's hardcover wrap, hosted on Melori.
        title: "The Hikari Advanced Coloring Book",
        subject: "A detailed coloring book with mystery challenges",
        badge: "Hardcover",
        blurb: "50 detailed designs and mystery challenges.",
        asin: "B0HPFDL9C4",
        coverSrc: "/images/books/hikari-advanced-coloring-book.jpg",
      },
    ],
  },
  {
    id: "woe",
    name: "WOE",
    audience: "Fiction",
    description:
      "Carter Wilson is a Chicago photographer, six months clean, who finds out someone has been watching him. Every woman in his life could be a friend or a foe. Some of it's joy and some of it's woe.",
    books: [
      {
        title: "WOE",
        subject: "A Chicago novel about a photographer who is being watched",
        blurb: "Carter Wilson has spent fifteen years reading faces. He has never turned the lens on himself.",
        asin: "B0HK7M9M97",
        coverId: "61Lr8Sv4XHL",
        // No audio sample (Karl, 6 Dec 2026): the Chapter 27 recording was from
        // the 18+ edition, so it was taken off this book and the homepage.
        // Clip (Karl, 6 Dec 2026): Ep. 103 penthouse arrival, the elevator
        // opens and Patrice in the silver dress. His pick for the opener.
        clip: {
          src: "/video/woe-penthouse-arrival.mp4",
          poster: "/video/woe-penthouse-arrival.jpg",
          label: "WOE: the penthouse arrival",
        },
      },
      {
        // Added 2026-12-06 (Karl). Expanded adult edition, Google Play ebook
        // ($7.99). Never on Kindle (explicit chapters), so the cover links to
        // Google Play. Cover served by Google Play itself.
        title: "WOE: Second Edition",
        subject: "The expanded 18+ edition of the Chicago novel",
        badge: "Expanded · 18+",
        blurb: "Adults only. New, explicit chapters that follow Carter past Jennifer and into the years after.",
        url: "https://play.google.com/store/books/details/Karl_Ray_WOE?id=YZAwEgAAQBAJ",
        // IngramSpark paperback, sold through Bookshop.org (Karl, 2026-12-29).
        paperback: {
          url: "https://bookshop.org/p/books/woe/a016b1f3a306d855?ean=9798168241380",
          label: "Get the paperback · 18+",
        },
        coverSrc: "https://play.google.com/books/publisher/content/images/frontcover/YZAwEgAAQBAJ?fife=w600-h900",
      },
    ],
  },
  {
    // Added 2026-12-06 (Karl). Google Play ebook ($4.99); the IngramSpark
    // paperback is still in proof. Cover served by Google Play itself.
    id: "yarn",
    name: "YARN",
    audience: "Fiction · thriller",
    description:
      "In Chicago, a yawn is a doorway. A young woman slips into her ex through his yawn and can't stop going back, until she finds out she isn't the only one with the gift. A thriller about love, legacy and doing right by people. Some stories catch.",
    books: [
      {
        title: "YARN",
        subject: "A Chicago thriller about contagious yawns",
        blurb: "A yawn is a doorway. Some stories catch.",
        url: "https://play.google.com/store/books/details/Karl_Ray_YARN?id=L1oyEgAAQBAJ",
        coverSrc: "https://play.google.com/books/publisher/content/images/frontcover/L1oyEgAAQBAJ?fife=w600-h900",
        // Chapter 29 read aloud (Karl, 6 Dec 2026: "Yes, Chapter 29 The Curve").
        listen: {
          label: "Listen to Chapter 29: The Curve",
          src: "/audio/yarn-ch29-sample.mp3",
          title: "YARN — Chapter 29: The Curve",
        },
      },
    ],
  },
];

// The groups /books is laid out in (Karl, 2026-11-29: "list my books in a few
// groups"). Grouped by who the book is for, not by series, so a parent, a
// teen or a history reader finds their shelf in one tap. Every series belongs
// to exactly one group (scripts/books-groups.test.ts holds this).
export type BookGroup = { id: string; name: string; tagline: string; seriesIds: string[] };

export const BOOK_GROUPS: BookGroup[] = [
  {
    id: "kids",
    name: "Kids & Family",
    tagline: "Picture books and activity books for ages 3–8.",
    seriesIds: ["melori-band", "melori-band-activity", "hikari-discovers"],
  },
  {
    id: "teens",
    name: "Teens & Young Adults",
    tagline: "Real relationship problems, talked through out loud.",
    seriesIds: ["say-it-out-loud"],
  },
  {
    id: "history",
    name: "History",
    tagline: "True history for teens, adults and schools.",
    seriesIds: ["without-the-blacks", "was-it-just-business"],
  },
  {
    id: "fiction",
    name: "Fiction",
    tagline: "Stories for grown readers.",
    seriesIds: ["woe", "yarn"],
  },
  {
    id: "life",
    name: "Life & Memoir",
    tagline: "Stress, self-care, and a life worth finishing.",
    seriesIds: ["right-before-my-song", "denny"],
  },
];

// Say It Out Loud's five couples and the two books each one carries, for the
// series' own page (Karl, 21 Dec 2026). scripts/say-it-out-loud.test.ts checks
// that every book in the series belongs to exactly one couple.
export const SIOL_COUPLES: { names: string; titles: string[] }[] = [
  { names: "Tobi & Dae", titles: ["The Table", "First Try"] },
  { names: "Kai & Sol", titles: ["Plus One", "The Break"] },
  { names: "Dre & Imani", titles: ["The Difference", "One Hour Ahead"] },
  { names: "Zion & Jas", titles: ["Read Receipts", "Five Years From Now"] },
  { names: "Rome & Nia", titles: ["The Post", "Blank Wall"] },
];

/** A series by its id (also its share link: /books/<id>). */
export function seriesById(id: string): BookSeries | undefined {
  return BOOK_SERIES.find((s) => s.id === id);
}

/** The series in a group, in the group's order. */
export function seriesInGroup(group: BookGroup): BookSeries[] {
  return group.seriesIds
    .map((id) => BOOK_SERIES.find((s) => s.id === id))
    .filter((s): s is BookSeries => !!s);
}

/** The book's cover image (Melori-hosted first, then Amazon's), or null. */
export function coverUrlFor(book: Book): string | null {
  if (book.coverSrc) return book.coverSrc;
  return book.coverId
    ? `https://m.media-amazon.com/images/I/${book.coverId}._SY450_.jpg`
    : null;
}

// One page per book (Karl, 5 Dec 2026: "the google find is a great idea").
// /books holds all 28 covers on one URL, so Google had no page that answers a
// search like "picture book about a shy kid". Each live book now gets
// /books/<series>/<slug>, built from this file, so a new book gets its page
// and sitemap entry on its own.

/** URL-safe slug from a title: "Biscuit's Big Secret" -> "biscuits-big-secret". */
export function bookSlug(book: Book): string {
  return book.title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** A book is live when it is out and has somewhere to buy it. */
export function isLiveBook(book: Book): boolean {
  return book.live !== false && !!bookUrlFor(book);
}

/** The path of a book's own page. */
export function bookPagePath(series: BookSeries, book: Book): string {
  return `/books/${series.id}/${bookSlug(book)}`;
}

/** Every live book with its series, in page order. */
export function allLiveBooks(): { series: BookSeries; book: Book }[] {
  return BOOK_SERIES.flatMap((series) =>
    series.books.filter(isLiveBook).map((book) => ({ series, book })),
  );
}

/** A live book by its series id and slug. */
export function findBook(seriesId: string, slug: string): { series: BookSeries; book: Book } | undefined {
  return allLiveBooks().find((e) => e.series.id === seriesId && bookSlug(e.book) === slug);
}

/** Where tapping the cover goes: the book's own store page. */
export function bookUrlFor(book: Book): string | null {
  if (book.url) return book.url;
  return book.asin ? `https://www.amazon.com/dp/${book.asin}` : null;
}
