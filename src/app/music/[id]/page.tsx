import Link from "next/link";
import MusicLikeButton from "@/components/MusicLikeButton";
import { notFound, redirect } from "next/navigation";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getArtistRefsByProfileId } from "@/lib/catalog";
import StudioTrackPlayButton from "./StudioTrackPlayButton";
import ExplicitBadge from "@/components/ExplicitBadge";
import ExplicitCoverBadge from "@/components/ExplicitCoverBadge";
import ReportExplicitButton from "@/components/ReportExplicitButton";

export const dynamic = "force-dynamic";

// Public detail page for a studio_tracks row. This closes the loop for the
// "View" button in the Studio TrackList (which links to /music/<track.id>),
// so an artist can visit their own uploaded track exactly as a fan would.
//
// Design choice: keep this route Studio-only. Legacy `releases` use the
// `[slug]` route, and a slug never looks like a UUID, so there is no
// collision. If a caller lands here with a non-UUID id, the DB filter simply
// returns no row and we render notFound() — the URL pattern stays clean.
interface StudioTrackDetail {
  id: string;
  title: string;
  artist: string;
  album: string | null;
  genre: string | null;
  cover_url: string | null;
  preview_url: string | null;
  duration: number | null;
  status: string;
  explicit: boolean;
  created_at: string;
  profile_id: string | null;
  profile: {
    display_name: string | null;
    avatar_url: string | null;
  } | null;
}

async function getPublishedStudioTrack(
  id: string,
): Promise<StudioTrackDetail | null> {
  // UUIDs only. `.eq("id", …)` with a non-UUID value would raise a Postgres
  // error rather than returning empty; guard upfront so a slug-shaped URL
  // just 404s cleanly.
  const uuid = /^[0-9a-f-]{36}$/i;
  if (!uuid.test(id)) return null;

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("studio_tracks")
    .select(
      "id, title, artist, album, genre, cover_url, preview_url, duration, status, explicit, created_at, profile_id, profile:profiles!studio_tracks_profile_id_fkey(display_name, avatar_url)",
    )
    .eq("id", id)
    .eq("status", "published")
    .eq("moderation_status", "clean")
    .maybeSingle();

  if (error || !data) return null;

  // Supabase returns embeds as either an object or a single-item array
  // depending on relationship shape; normalize to a single object.
  const raw = data as unknown as StudioTrackDetail & {
    profile: StudioTrackDetail["profile"] | StudioTrackDetail["profile"][];
  };
  const profile = Array.isArray(raw.profile) ? raw.profile[0] ?? null : raw.profile;
  return { ...(raw as StudioTrackDetail), profile };
}

// Catalog songs (legacy `tracks`, numeric ids) have no page of their own; the
// share link /music/<id> (src/lib/songLinks.ts) forwards to the song's album.
// Same publish + moderation gates as the stream route, so an unpublished or
// flagged song 404s instead of revealing its album.
async function legacyAlbumPath(id: string): Promise<string | null> {
  if (!/^\d{1,12}$/.test(id)) return null;
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from("tracks")
    .select("id, release:releases!inner(slug, is_published)")
    .eq("id", Number(id))
    .eq("is_published", true)
    .or("moderation_status.is.null,moderation_status.eq.clean")
    .maybeSingle();
  const rel = data ? (data as unknown as { release: { slug: string | null; is_published: boolean } | { slug: string | null; is_published: boolean }[] }).release : null;
  const r = Array.isArray(rel) ? rel[0] : rel;
  if (!r || r.is_published === false || !r.slug) return null;
  return `/albums/${encodeURIComponent(r.slug)}`;
}

function formatDuration(seconds: number | null): string {
  if (!seconds || seconds <= 0) return "";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default async function StudioTrackPage(
  props: {
    params: Promise<{ id: string }>;
  }
) {
  const params = await props.params;
  if (/^\d+$/.test(params.id)) {
    const album = await legacyAlbumPath(params.id);
    if (album) redirect(album);
    notFound();
  }
  const track = await getPublishedStudioTrack(params.id);
  if (!track) notFound();

  const displayArtist = track.profile?.display_name?.trim() || track.artist;
  const duration = formatDuration(track.duration);

  // Resolve the uploader to their public artist page so their name is a link
  // here just like it is on every card.
  const artistRefs = track.profile_id
    ? await getArtistRefsByProfileId([track.profile_id]).catch(() => new Map())
    : new Map();
  const artistRef = track.profile_id ? artistRefs.get(track.profile_id) : null;
  return (
    <div className="mx-auto max-w-3xl px-6 py-12">
      <Link
        href="/music"
        className="text-sm text-text-secondary hover:text-[#c9a96e]"
      >
        ← Back to Music
      </Link>
      <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-start">
        {track.cover_url ? (
          <div className="relative h-48 w-48 flex-shrink-0 overflow-hidden rounded-2xl shadow-lg">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={track.cover_url}
              alt={`${track.title} cover art`}
              className="h-full w-full object-cover"
            />
            <ExplicitCoverBadge explicit={track.explicit} />
          </div>
        ) : (
          <div className="flex h-48 w-48 flex-shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#c9a96e]/20 to-[#a08050]/20 text-6xl">
            🎵
          </div>
        )}

        <div className="min-w-0 flex-1">
          <p className="text-xs uppercase tracking-wide text-text-secondary">
            {track.genre ?? "Single"}
          </p>
          <h1 className="mt-1 flex items-center gap-3 text-3xl font-bold sm:text-4xl">
            <span>{track.title}</span>
            <ExplicitBadge explicit={track.explicit} className="h-5 min-w-5 text-xs" />
          </h1>
          <div className="mt-2">
            <MusicLikeButton itemKey={`studio_track:${track.id}`} title={track.title} size="lg" />
          </div>
          {artistRef ? (
            <Link
              href={`/artists/${artistRef.slug}`}
              className="mt-2 inline-block text-lg text-text-secondary transition-colors hover:text-[#c9a96e] hover:underline"
            >
              {artistRef.name || displayArtist}
            </Link>
          ) : (
            <p className="mt-2 text-lg text-text-secondary">{displayArtist}</p>
          )}
          {track.album && (
            <p className="mt-1 text-sm text-text-secondary/80">
              From {track.album}
            </p>
          )}
          {duration && (
            <p className="mt-1 text-sm text-text-secondary/80">{duration}</p>
          )}
          {/* Route playback through PlayerProvider so listens get logged and
              superfan gating works. The old bare <audio> element skipped both. */}
          <StudioTrackPlayButton
            track={{
              id: track.id,
              title: track.title,
              displayArtist,
              coverUrl: track.cover_url,
              explicit: track.explicit === true,
            }}
          />
          <div className="mt-3">
            <ReportExplicitButton
              track={{ id: track.id, sourceType: "studio", explicit: track.explicit }}
            />
          </div>

        </div>
      </div>
    </div>
  );
}
