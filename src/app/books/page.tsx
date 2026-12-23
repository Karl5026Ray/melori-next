import type { Metadata } from "next";
import BookCover from "@/components/books/BookCover";
import GiftSignup from "@/components/books/GiftSignup";
import { BookListenButton } from "@/components/books/BookSample";
import Link from "next/link";
import { BOOK_GROUPS, BOOK_SERIES, bookPagePath, bookUrlFor, coverUrlFor, isLiveBook, seriesInGroup, type Book, type BookSeries } from "@/lib/books";

const description =
  "The Melori Band picture books, the Without The Blacks history series, the Say It Out Loud teen series, Right Before My Song, Denny: Never Give Up, Hikari Discovers, and WOE.";

export const metadata: Metadata = {
  alternates: { canonical: "/books" },
  title: "Books",
  description,
  // Link preview shows all ten Melori Band covers (Karl, 29 Nov 2026), so every
  // share of melorimusic.org/books sells the books instead of showing the logo.
  openGraph: { title: "Books by Karl Ray", description, images: [{ url: "/images/books-og.jpg", width: 1200, height: 630 }] },
  twitter: { card: "summary_large_image", images: ["/images/books-og.jpg"] },
};

// Hourly ISR so the seasonal note drops off on its date without a deploy.
export const revalidate = 3600;

const isLive = isLiveBook;

// Layout (Karl, 2026-10-03): no single-book hero. Pip alone at the top hid the
// rest of the catalog — "people need to see that there is more than what they
// first see." Shelves start right under the heading, three covers across on a
// phone, so the first screen already shows several books. Every cover is the
// same 2:3 size (see BookCover).
//
// The cover is the link (Karl: "if we just place the link with the cover people
// will tap it"). No "Get it on Amazon" button; the page does not advertise the
// store. The accessible name still says where it goes.
function BookCard({ book, series }: { book: Book; series: BookSeries }) {
  const live = isLive(book);
  const href = bookUrlFor(book);
  const inner = (
    <>
      <div className="transition-transform duration-200 group-hover:-translate-y-1 group-active:scale-[0.98]">
        <BookCover
          title={book.title}
          seriesId={series.id}
          seriesName={series.name}
          src={coverUrlFor(book)}
        />
      </div>
      {book.badge && (
        <span className="mt-2 block text-[10px] font-semibold uppercase tracking-wide text-brand-primary sm:text-xs">
          {book.badge}
          {!live && " · Soon"}
        </span>
      )}
      <span className="mt-0.5 block text-xs font-semibold leading-snug transition-colors group-hover:text-brand-primary sm:text-sm">
        {book.title}
      </span>
      {/* The blurbs were in the data all along and never shown (review,
          16 Nov 2026). Two lines max so the shelf stays a shelf. */}
      {book.blurb && (
        <span className="mt-1 line-clamp-2 block text-[11px] leading-snug text-text-secondary sm:text-xs">
          {book.blurb}
        </span>
      )}
    </>
  );
  if (!live || !href) return <div className="opacity-60">{inner}</div>;
  return (
    <div>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${book.title} (opens the book's store page)`}
        className="group block"
      >
        {inner}
      </a>
      <AboutLink series={series} book={book} />
      <TrailerLink series={series} book={book} />
      <WatchLink book={book} />
      <BookListenButton book={book} />
    </div>
  );
}

// The book's trailer (Karl, 8 Dec 2026: "add these as links to the books under
// about the book"). Goes to the book's own page, where the clip plays inline,
// so the cover still goes straight to the store.
function TrailerLink({ series, book }: { series: BookSeries; book: Book }) {
  if (!book.clip) return null;
  return (
    <Link
      href={`${bookPagePath(series, book)}#trailer`}
      data-testid="book-trailer"
      className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-brand-primary hover:underline sm:text-xs"
    >
      <span aria-hidden>▶</span> Watch the trailer
    </Link>
  );
}

// A video of the book (Karl, 2026-11-29: "add a link to Pip and The Table on
// YouTube"). A plain link under the card, so the cover still goes to the book.
function WatchLink({ book }: { book: Book }) {
  if (!book.watch) return null;
  return (
    <a
      href={book.watch.href}
      target="_blank"
      rel="noopener noreferrer"
      data-testid="book-watch"
      className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-brand-primary hover:underline sm:text-xs"
    >
      <span aria-hidden>▶</span> {book.watch.label}
    </a>
  );
}

// The book's own page on Melori (Karl, 5 Dec 2026). A plain link under the
// card, like WatchLink, so the cover still goes straight to the store. It is
// also how Google finds each book's page from /books.
function AboutLink({ series, book }: { series: BookSeries; book: Book }) {
  return (
    <Link
      href={bookPagePath(series, book)}
      data-testid="book-about"
      className="mt-1.5 block text-[11px] font-semibold text-text-secondary hover:text-brand-primary hover:underline sm:text-xs"
    >
      About this book &rarr;
    </Link>
  );
}

// One book on its own, with room to say what it is. Used on the shared shelf
// below: before 16 Nov 2026 those titles (Denny, WOE, Was It Just Business?,
// Right Before My Song) showed a bare cover with no pitch at all.
function StandaloneCard({ book, series }: { book: Book; series: BookSeries }) {
  const live = isLive(book);
  const href = bookUrlFor(book);
  const cover = (
    <div className="w-24 shrink-0 sm:w-28">
      <BookCover title={book.title} seriesId={series.id} seriesName={series.name} src={coverUrlFor(book)} />
    </div>
  );
  return (
    <div id={series.id} className={`scroll-mt-24 flex gap-4 rounded-2xl border border-brand-border p-3 sm:p-4 ${live ? "" : "opacity-60"}`}>
      {live && href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" aria-label={`${book.title} (opens the book's store page)`} className="transition-transform hover:-translate-y-0.5">
          {cover}
        </a>
      ) : (
        cover
      )}
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-text-secondary sm:text-xs">{series.audience}</p>
        <h3 className="mt-0.5 text-base font-bold leading-snug sm:text-lg">
          {live && href ? (
            <a href={href} target="_blank" rel="noopener noreferrer" className="hover:text-brand-primary">
              {book.title}
            </a>
          ) : (
            book.title
          )}
        </h3>
        <p className="mt-1.5 text-sm leading-relaxed text-text-secondary">{series.description}</p>
        {live && <AboutLink series={series} book={book} />}
        <WatchLink book={book} />
        <BookListenButton book={book} />
      </div>
    </div>
  );
}

const liveCount = BOOK_SERIES.flatMap((s) => s.books).filter(isLive).length;

// One series' shelf inside a group. A one-book series gets a card with room
// for its pitch instead of a near-empty row of covers.
function SeriesShelf({ series, today }: { series: BookSeries; today: string }) {
  const out = series.books.filter(isLive);
  const next = series.books.filter((b) => !isLive(b));
  if (series.books.length === 1) {
    return <StandaloneCard book={series.books[0]!} series={series} />;
  }
  return (
    <div id={series.id} className="scroll-mt-24">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h3 className="text-lg font-bold sm:text-xl">{series.name}</h3>
        <span className="text-xs font-semibold uppercase tracking-widest text-text-secondary">{series.audience}</span>
        {next.length > 0 && (
          <span className="text-sm text-text-secondary">
            {out.length} of {series.books.length} out now
          </span>
        )}
      </div>
      <p className="mt-1 max-w-2xl text-sm text-text-secondary">{series.description}</p>
      {/* The one series with its own page so far (Karl, 21 Dec 2026). */}
      {series.id === "say-it-out-loud" && (
        <p className="mt-3 text-sm">
          <Link href={`/books/${series.id}`} className="font-medium text-brand-primary hover:underline">
            Meet the couples and watch the stories &rarr;
          </Link>
        </p>
      )}
      {series.seasonal && today < series.seasonal.until && (
        <p className="mt-3 inline-block rounded-full bg-brand-primary/15 px-3 py-1.5 text-sm font-semibold text-brand-primary" data-testid="books-seasonal">
          {series.seasonal.line}
        </p>
      )}
      {series.listen && (
        <p className="mt-3 max-w-2xl text-sm">
          <a href={series.listen.href} className="font-medium text-brand-primary hover:underline" data-testid="books-listen">
            {series.listen.line} &rarr;
          </a>
        </p>
      )}
      <div className="mt-5 grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-4 sm:gap-x-5 lg:grid-cols-6">
        {[...out, ...next].map((book) => (
          <BookCard key={book.title} book={book} series={series} />
        ))}
      </div>
    </div>
  );
}

export default function BooksPage() {
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
      <h1 className="text-3xl font-bold md:text-4xl">Books</h1>
      <p className="mt-2 max-w-2xl text-text-secondary">
        {liveCount} books and counting, for kids, teens and grown readers. Tap any cover to get the book.
      </p>

      {/* Free gift for an email (Karl, 5 Dec 2026). */}
      <div className="mt-6 max-w-3xl">
        <GiftSignup compact />
      </div>

      <nav aria-label="Book groups" className="mt-6 flex flex-wrap gap-2">
        {BOOK_GROUPS.map((g) => (
          <a
            key={g.id}
            href={`#${g.id}`}
            className="rounded-full border border-brand-border px-3 py-1.5 text-sm text-text-secondary transition-colors hover:text-brand-primary"
          >
            {g.name}
          </a>
        ))}
      </nav>

      {BOOK_GROUPS.map((group, i) => {
        const series = seriesInGroup(group);
        const shelves = series.filter((s) => s.books.length > 1);
        const singles = series.filter((s) => s.books.length === 1);
        return (
          <section
            key={group.id}
            id={group.id}
            data-testid="book-group"
            className={`scroll-mt-24 ${i === 0 ? "mt-8" : "mt-12 border-t border-brand-border pt-8"}`}
          >
            <h2 className="text-2xl font-bold sm:text-3xl">{group.name}</h2>
            <p className="mt-1 text-sm text-text-secondary">{group.tagline}</p>
            <div className="mt-6 space-y-10">
              {shelves.map((s) => (
                <SeriesShelf key={s.id} series={s} today={today} />
              ))}
              {singles.length > 0 && (
                <div className="grid gap-4 sm:grid-cols-2">
                  {singles.map((s) => (
                    <SeriesShelf key={s.id} series={s} today={today} />
                  ))}
                </div>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
