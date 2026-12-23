import type { Metadata } from "next";
import MusicLikeButton from "@/components/MusicLikeButton";
import Link from "next/link";
import { notFound } from "next/navigation";
import CoverImage from "@/components/CoverImage";
import PlayReleaseButton from "@/components/PlayReleaseButton";
import TrackList from "@/components/TrackList";
import JsonLd from "@/components/JsonLd";
import GetMusicLink from "@/components/GetMusicLink";
import { getReleaseBySlug } from "@/lib/data";
import { redactMediaPaths } from "@/lib/publicTrack";
import { musicMetaText } from "@/lib/metaText";
import { SITE_URL } from "@/lib/site";

// ISR, not force-dynamic: a dynamic page is stamped `no-store`, which iOS
// in-app browsers throw away ("This page couldn't load", issue #280). Reads go
// through getSupabaseCatalogReader, so changes show within a minute.
export const revalidate = 60;

export function generateStaticParams() {
  return [];
}

export async function generateMetadata(
  props: {
    params: Promise<{ slug: string }>;
  }
): Promise<Metadata> {
  const params = await props.params;
  const data = await getReleaseBySlug(params.slug).catch(() => null);
  if (!data) return { title: "Release not found" };

  const { release, artist } = data;
  const byline = artist ? ` by ${artist.name}` : "";
  // The search-result sentence (migration 098) first; the release's own
  // description is still what the page shows.
  const description = musicMetaText(
    release.seo_description ??
    release.description ??
    `Listen to ${release.title}${byline} on Melori, home of independent artists. Hear it with a free account, no ads.`,
  );
  const images = release.cover_art_url
    ? [release.cover_art_url]
    : ["/images/og-card.png"];

  return {
    title: release.title,
    description,
    alternates: { canonical: `/albums/${release.slug}` },
    openGraph: { title: release.title, description, type: "music.album", images },
    twitter: { title: release.title, description, images },
  };
}

export default async function AlbumDetailPage(
  props: {
    params: Promise<{ slug: string }>;
  }
) {
  const params = await props.params;
  const data = await getReleaseBySlug(params.slug).catch(() => null);
  if (!data) notFound();

  // This page is public (2026-10-15); the storage paths are not. See
  // src/lib/publicTrack.ts — playback streams by id through a signed-in route.
  const { release, artist } = data;
  const tracks = redactMediaPaths(data.tracks);

  return (
    <article className="max-w-6xl mx-auto px-6 py-12">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "MusicAlbum",
          name: release.title,
          url: `${SITE_URL}/albums/${release.slug}`,
          ...(release.cover_art_url ? { image: release.cover_art_url } : {}),
          ...(release.release_date ? { datePublished: release.release_date } : {}),
          ...(artist
            ? { byArtist: { "@type": "MusicGroup", name: artist.name, url: `${SITE_URL}/artists/${artist.slug}` } }
            : {}),
          numTracks: tracks.length,
          track: tracks.map((t, i) => ({
            "@type": "MusicRecording",
            name: t.title,
            position: t.track_number ?? i + 1,
          })),
        }}
      />
      <div className="flex flex-col gap-8 md:flex-row">
        {/* Cover + meta */}
        <div className="w-full max-w-xs shrink-0">
          <CoverImage
            src={release.cover_art_url}
            alt={release.title}
            className="aspect-square w-full"
            sizes="(max-width: 640px) 85vw, 320px"
            priority
            // Any explicit track marks the release, as on other music apps.
            explicit={tracks.some((t) => t.explicit)}
          />
          <div className="mt-4 flex items-start justify-between gap-3">
            <h1 className="text-2xl font-bold">{release.title}</h1>
            <MusicLikeButton itemKey={`release:${release.id}`} title={release.title} size="lg" />
          </div>
          {artist && (
            <Link
              href={`/artists/${artist.slug}`}
              className="mt-1 inline-block text-text-secondary transition-colors hover:text-brand-primary"
            >
              {artist.name}
            </Link>
          )}
          <div className="mt-3 flex items-center gap-3 text-sm">
            <span className="uppercase tracking-wide text-text-secondary">
              {release.release_type}
            </span>
          </div>
          <PlayReleaseButton
            tracks={tracks}
            artistName={artist?.name ?? null}
            coverUrl={release.cover_art_url}
          />
          <div>
            <GetMusicLink
              url={release.buy_url}
              title={release.title}
              label={release.release_type === "single" ? "Get the song" : "Get the album"}
            />
          </div>
          {release.description && (
            <p className="mt-4 text-sm text-text-secondary">
              {release.description}
            </p>
          )}
        </div>

        {/* Tracklist */}
        <div className="min-w-0 flex-1">
          <h2 className="mb-4 text-xl font-bold">Tracks</h2>
          <TrackList
            tracks={tracks}
            artistName={artist?.name ?? null}
            coverUrl={release.cover_art_url}
          />
        </div>
      </div>
    </article>
  );
}
