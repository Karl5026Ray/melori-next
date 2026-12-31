import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import BookCover from "@/components/books/BookCover";
import { BookListenButton } from "@/components/books/BookSample";
import { BookClip } from "@/components/books/BookClip";
import GiftSignup from "@/components/books/GiftSignup";
import JsonLd from "@/components/JsonLd";
import { giftForSeries } from "@/lib/gifts";
import {
  allLiveBooks,
  bookPagePath,
  bookSlug,
  bookUrlFor,
  coverUrlFor,
  findBook,
  isLiveBook,
} from "@/lib/books";
import { SITE_URL } from "@/lib/site";
import { metaText } from "@/lib/metaText";

// One page per book (Karl, 5 Dec 2026). /books shows every cover on one URL,
// which gives Google nothing to match a search for one book or one subject.
// This page says what the book is, who it's for and where to get it, with
// structured data describing the same facts.
//
// Karl's rule from /books still holds: the cover is the link to the store and
// the page doesn't advertise Amazon. The text link says "Get the book".

export const dynamicParams = false;
export const revalidate = 3600;

export function generateStaticParams() {
  return allLiveBooks().map(({ series, book }) => ({ series: series.id, book: bookSlug(book) }));
}

type Props = { params: Promise<{ series: string; book: string }> };

function describe(blurb: string | undefined, seriesDescription: string): string {
  return blurb ? `${blurb} ${seriesDescription}` : seriesDescription;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { series: seriesId, book: slug } = await params;
  const found = findBook(seriesId, slug);
  if (!found) return {};
  const { series, book } = found;
  const title = `${book.title} by Karl Ray`;
  // The <title> also says what the book is, so a search by subject can match it.
  const searchTitle = book.subject ? `${book.title}: ${book.subject}` : title;
  const description = metaText(describe(book.blurb, series.description));
  const path = bookPagePath(series, book);
  const cover = coverUrlFor(book);
  // Explicit images: without them the link preview would fall back to the
  // series' collection image from ../opengraph-image.tsx.
  const images = cover ? [{ url: cover, alt: `Cover of ${book.title}` }] : undefined;
  return {
    title: searchTitle,
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, type: "book", images },
    twitter: { card: "summary_large_image", title, description, images: cover ? [cover] : undefined },
  };
}

export default async function BookPage({ params }: Props) {
  const { series: seriesId, book: slug } = await params;
  const found = findBook(seriesId, slug);
  if (!found) notFound();
  const { series, book } = found;

  const store = bookUrlFor(book)!;
  const cover = coverUrlFor(book);
  const multi = series.books.length > 1;
  const others = series.books.filter((b) => b !== book && isLiveBook(b));
  const description = describe(book.blurb, series.description);
  const absCover = cover && !/^https?:\/\//.test(cover) ? `${SITE_URL}${cover}` : cover;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-12">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Book",
          name: book.title,
          description,
          ...(book.subject ? { about: book.subject } : {}),
          url: `${SITE_URL}${bookPagePath(series, book)}`,
          ...(absCover ? { image: absCover } : {}),
          author: { "@type": "Person", name: "Karl Ray", url: `${SITE_URL}/karlray` },
          ...(multi ? { isPartOf: { "@type": "BookSeries", name: series.name } } : {}),
          sameAs: book.paperback ? [store, book.paperback.url] : store,
        }}
      />

      <nav aria-label="Breadcrumb" className="text-sm text-text-secondary">
        <Link href="/books" className="hover:text-brand-primary">
          Books
        </Link>
        {multi && (
          <>
            <span aria-hidden> / </span>
            <Link href={`/books/${series.id}`} className="hover:text-brand-primary">
              {series.name}
            </Link>
          </>
        )}
      </nav>

      <div className="mt-6 grid gap-8 sm:grid-cols-[minmax(0,14rem)_1fr]">
        <a
          href={store}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${book.title} (opens the book's store page)`}
          className="mx-auto w-48 transition-transform hover:-translate-y-1 sm:mx-0 sm:w-full"
        >
          <BookCover title={book.title} seriesId={series.id} seriesName={series.name} src={cover} large />
        </a>

        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-widest text-text-secondary">
            {multi ? `${series.name}${book.badge ? ` · ${book.badge}` : ""}` : series.audience}
          </p>
          <h1 className="mt-1 text-3xl font-bold leading-tight md:text-4xl">{book.title}</h1>
          <p className="mt-1 text-text-secondary">by Karl Ray</p>
          {book.subject && (
            <h2 data-testid="book-subject" className="mt-3 text-lg font-semibold">
              {book.subject}
            </h2>
          )}
          {multi && <p className="mt-1 text-sm text-text-secondary">{series.audience}</p>}

          {book.blurb && <p className="mt-5 text-lg leading-relaxed">{book.blurb}</p>}
          <p className="mt-4 leading-relaxed text-text-secondary">{series.description}</p>

          <div className="mt-6 flex flex-wrap items-center gap-4">
            <a
              href={store}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="book-get"
              className="rounded-full bg-brand-primary px-5 py-2.5 font-semibold text-white transition-colors hover:bg-brand-primary-dark"
            >
              {book.paperback ? "Get the ebook" : "Get the book"}
            </a>
            {book.paperback && (
              <a
                href={book.paperback.url}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="book-get-paperback"
                className="rounded-full border border-brand-primary px-5 py-2.5 font-semibold text-brand-primary transition-colors hover:bg-brand-primary hover:text-white"
              >
                {book.paperback.label}
              </a>
            )}
            {book.watch && (
              <a
                href={book.watch.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-brand-primary hover:underline"
              >
                <span aria-hidden>▶</span> {book.watch.label}
              </a>
            )}
          </div>
          <BookListenButton book={book} />

          <BookClip book={book} />

          {series.listen && (
            <p className="mt-5 text-sm">
              <a href={series.listen.href} className="font-medium text-brand-primary hover:underline">
                {series.listen.line} &rarr;
              </a>
            </p>
          )}
        </div>
      </div>

      <div className="mt-12">
        <GiftSignup defaultGiftId={giftForSeries(series.id).id} />
      </div>

      {others.length > 0 && (
        <section className="mt-14 border-t border-brand-border pt-8">
          <h2 className="text-xl font-bold">More in {series.name}</h2>
          <div className="mt-5 grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-5">
            {others.map((b) => (
              <Link key={b.title} href={bookPagePath(series, b)} className="group block">
                <BookCover title={b.title} seriesId={series.id} seriesName={series.name} src={coverUrlFor(b)} />
                {b.badge && (
                  <span className="mt-2 block text-xs font-semibold uppercase tracking-wide text-brand-primary">
                    {b.badge}
                  </span>
                )}
                <span className="mt-0.5 block text-xs font-semibold leading-snug group-hover:text-brand-primary sm:text-sm">
                  {b.title}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <p className="mt-12 text-sm">
        <Link href="/books" className="font-semibold text-brand-primary hover:underline">
          &larr; All books by Karl Ray
        </Link>
      </p>
    </div>
  );
}
