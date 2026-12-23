import type { Metadata } from "next";
import { notFound } from "next/navigation";
import BooksPage from "../page";
import SayItOutLoudPage from "@/components/books/SayItOutLoudPage";
import ScrollToShelf from "@/components/books/ScrollToShelf";
import { BOOK_SERIES, seriesById } from "@/lib/books";
import { metaText } from "@/lib/metaText";

// One share link per collection (Karl, 29 Nov 2026): "place the main collection
// we are advertising with that same link and just swap the cover". Each
// /books/<series> opens the same Books page, scrolled to that collection, but
// its link preview (opengraph-image.tsx beside this file) shows that
// collection's own covers instead of the Melori logo.
//
// It renders the page rather than redirecting to /books#<series>: Facebook
// follows redirects and would take the preview from /books instead.

export const dynamicParams = false;
export const revalidate = 3600;

export function generateStaticParams() {
  return BOOK_SERIES.map((s) => ({ series: s.id }));
}

type Props = { params: Promise<{ series: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const series = seriesById((await params).series);
  if (!series) return {};
  // "Books" keeps a one-book series apart from that book's own page.
  const title = `${series.name} Books by Karl Ray`;
  const description = metaText(series.description);
  return {
    title,
    description,
    alternates: { canonical: `/books/${series.id}` },
    openGraph: { title, description, url: `/books/${series.id}` },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function SeriesBooksPage({ params }: Props) {
  const series = seriesById((await params).series);
  if (!series) notFound();
  // Its own page, not the catalog (Karl, 21 Dec 2026).
  if (series.id === "say-it-out-loud") return <SayItOutLoudPage series={series} />;
  return (
    <>
      <BooksPage />
      <ScrollToShelf id={series.id} />
    </>
  );
}
