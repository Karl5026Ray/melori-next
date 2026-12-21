import Link from "next/link";
import BookCover from "@/components/books/BookCover";
import { CHANNELS, channelUrl } from "@/lib/channels";
import { SIOL_COUPLES, bookPagePath, coverUrlFor, isLiveBook, type BookSeries } from "@/lib/books";
import { parseYouTubeUrl, youtubeEmbedUrl } from "@/lib/youtube";

// Say It Out Loud's own page (Karl, 21 Dec 2026). It is a show as well as a
// book series now, so /books/say-it-out-loud opens this instead of the whole
// catalog: watch first, then the ten books under the couple they belong to.
//
// Everything is read from src/lib/books.ts. Give a book a `watch` link and its
// video appears here on its own; give it a `clip` and its trailer does.
export default function SayItOutLoudPage({ series }: { series: BookSeries }) {
  const live = series.books.filter(isLiveBook);
  const videos = live.flatMap((book) => {
    const video = book.watch && parseYouTubeUrl(book.watch.href);
    return video ? [{ book, video }] : [];
  });
  const trailers = live.filter((b) => b.clip);
  const channel = CHANNELS.find((c) => c.handle === "SayItOutLoudSeries");

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-12">
      <nav aria-label="Breadcrumb" className="text-sm text-text-secondary">
        <Link href="/books" className="hover:text-brand-primary">
          Books
        </Link>
      </nav>

      <h1 className="mt-4 text-4xl font-bold leading-tight md:text-5xl">{series.name}</h1>
      <p className="mt-1 text-text-secondary">by Karl Ray · {series.audience}</p>
      <p className="mt-4 max-w-2xl text-lg leading-relaxed">{series.description}</p>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <a
          href="#books"
          className="rounded-full bg-brand-primary px-5 py-2.5 font-semibold text-white transition-colors hover:bg-brand-primary-dark"
        >
          See the books
        </a>
        {channel && (
          <a
            href={channelUrl(channel)}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="siol-channel"
            className="font-semibold text-brand-primary hover:underline"
          >
            Watch on YouTube
          </a>
        )}
      </div>

      {videos.length > 0 && (
        <section id="watch" className="mt-12 scroll-mt-24">
          <h2 className="text-2xl font-bold">Watch the stories</h2>
          <div className={`mt-5 grid gap-6 ${videos.length > 1 ? "sm:grid-cols-2" : ""}`}>
            {videos.map(({ book, video }) => (
              <figure key={book.title}>
                <iframe
                  src={youtubeEmbedUrl(video.id, { loop: false, enableJsApi: true })}
                  data-rotate-fill=""
                  title={`${book.title}, ${series.name}`}
                  loading="lazy"
                  allow="encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                  data-testid="siol-video"
                  className="aspect-video w-full rounded-xl border-0 bg-black"
                />
                <figcaption className="mt-2 font-semibold">{book.title}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      {trailers.length > 0 && (
        <section id="trailers" className="mt-12 scroll-mt-24">
          <h2 className="text-2xl font-bold">Trailers</h2>
          <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-6 lg:grid-cols-4">
            {trailers.map((book) => (
              <Link
                key={book.title}
                href={`${bookPagePath(series, book)}#trailer`}
                data-testid="siol-trailer"
                className="group block"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={book.clip!.poster}
                  alt=""
                  loading="lazy"
                  className="aspect-video w-full rounded-lg object-cover"
                />
                <span className="mt-2 block text-sm font-semibold group-hover:text-brand-primary">
                  <span aria-hidden>▶</span> {book.title}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section id="books" className="mt-12 scroll-mt-24">
        <h2 className="text-2xl font-bold">The couples and their books</h2>
        <div className="mt-6 grid gap-x-10 gap-y-10 md:grid-cols-2">
          {SIOL_COUPLES.map((couple) => (
            <div key={couple.names} data-testid="siol-couple">
              <h3 className="text-lg font-bold">{couple.names}</h3>
              <div className="mt-3 grid grid-cols-2 gap-4">
                {live
                  .filter((b) => couple.titles.includes(b.title))
                  .map((book) => (
                    <Link key={book.title} href={bookPagePath(series, book)} className="group block">
                      <BookCover
                        title={book.title}
                        seriesId={series.id}
                        seriesName={series.name}
                        src={coverUrlFor(book)}
                      />
                      <span className="mt-2 block text-xs font-semibold text-brand-primary">{book.badge}</span>
                      <span className="block font-semibold leading-snug group-hover:text-brand-primary">
                        {book.title}
                      </span>
                      <span className="mt-1 block text-sm leading-snug text-text-secondary">{book.blurb}</span>
                    </Link>
                  ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <p className="mt-10 text-sm">
        <Link href="/books" className="font-semibold text-brand-primary hover:underline">
          &larr; All books by Karl Ray
        </Link>
      </p>
    </div>
  );
}
