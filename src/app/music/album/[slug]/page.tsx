import type { Metadata } from "next";
import MusicLikeButton from "@/components/MusicLikeButton";
import Link from "next/link";
import { notFound } from "next/navigation";
import CoverImage from "@/components/CoverImage";
import { getStudioAlbumBySlug } from "@/lib/catalog";
import JsonLd from "@/components/JsonLd";
import GetMusicLink from "@/components/GetMusicLink";
import { musicMetaText } from "@/lib/metaText";
import { SITE_URL } from "@/lib/site";
import StudioAlbumTracks from "./StudioAlbumTracks";

// ISR, not force-dynamic: a dynamic page is stamped `no-store`, which iOS
// in-app browsers throw away ("This page couldn't load", issue #280). Reads go
// through getSupabaseCatalogReader, so changes show within a minute.
export const revalidate = 60;

export function generateStaticParams() {
  return [];
}

// Public detail page for an artist-uploaded album (`studio_albums`).
//
// Three URL segments, so it cannot collide with /music/[id] (the studio
// single-track page) or /albums/[slug] (legacy releases). An unknown slug,
// or an album with nothing published behind it, 404s.

export async function generateMetadata(props: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const params = await props.params;
  const album = await getStudioAlbumBySlug(params.slug).catch(() => null);
  if (!album) return { title: "Album not found" };

  const description = musicMetaText(
    album.seoDescription ??
    album.description ??
    `${album.title} by ${album.artistName} on Melori, home of independent artists. Hear it with a free account, no ads.`,
  );
  const images = [album.coverUrl ?? "/images/og-card.png"];
  return {
    title: album.title,
    description,
    alternates: { canonical: `/music/album/${album.slug}` },
    openGraph: { title: album.title, description, type: "music.album", images },
    twitter: { title: album.title, description, images },
  };
}

export default async function StudioAlbumPage(props: {
  params: Promise<{ slug: string }>;
}) {
  const params = await props.params;
  const album = await getStudioAlbumBySlug(params.slug).catch(() => null);
  if (!album) notFound();

  return (
    <div className="mx-auto max-w-4xl px-6 py-12">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "MusicAlbum",
          name: album.title,
          url: `${SITE_URL}/music/album/${album.slug}`,
          ...(album.coverUrl ? { image: album.coverUrl } : {}),
          byArtist: {
            "@type": "MusicGroup",
            name: album.artistName,
            ...(album.artist ? { url: `${SITE_URL}/artists/${album.artist.slug}` } : {}),
          },
          numTracks: album.tracks.length,
          track: album.tracks.map((t, i) => ({ "@type": "MusicRecording", name: t.title, position: i + 1 })),
        }}
      />
      <Link
        href="/music"
        className="text-sm text-text-secondary hover:text-brand-primary"
      >
        ← Back to Music
      </Link>

      <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-start">
        <CoverImage
          src={album.coverUrl}
          alt={`${album.title} cover art`}
          className="h-48 w-48 shrink-0"
          sizes="192px"
          priority
          rounded="rounded-2xl"
          explicit={album.tracks.some((t) => t.explicit)}
        />

        <div className="min-w-0 flex-1">
          <p className="text-xs uppercase tracking-wide text-text-secondary">
            Album
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold sm:text-4xl">{album.title}</h1>
            <MusicLikeButton itemKey={`studio_album:${album.id}`} title={album.title} size="lg" />
          </div>

          {album.artist ? (
            <Link
              href={`/artists/${album.artist.slug}`}
              className="mt-2 inline-block text-lg text-text-secondary transition-colors hover:text-brand-primary hover:underline"
            >
              {album.artistName}
            </Link>
          ) : (
            <p className="mt-2 text-lg text-text-secondary">{album.artistName}</p>
          )}

          {album.description && (
            <p className="mt-3 max-w-2xl text-sm text-text-secondary">
              {album.description}
            </p>
          )}

          <p className="mt-3 text-sm text-text-secondary">
            {album.tracks.length} track{album.tracks.length === 1 ? "" : "s"} ·
            {" "}Free to play
          </p>
          <GetMusicLink url={album.buyUrl} title={album.title} />
        </div>
      </div>

      <section className="mt-10">
        <h2 className="mb-4 text-xl font-bold">Tracks</h2>
        <StudioAlbumTracks
          tracks={album.tracks}
          artistName={album.artistName}
        />
      </section>
    </div>
  );
}
