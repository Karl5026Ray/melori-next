// Live reads for the signed-out homepage (src/app/platform/page.tsx).
//
// Every read goes through getSupabaseCatalogReader(), which caches for 60s
// instead of no-store, so the page stays statically cached (ISR). That matters
// on iOS: a no-store response is what WKWebView treats as "page couldn't load"
// (issue #280, tasks/lessons.md). Every read also fails soft: the homepage is
// the front of the funnel and must render even if Supabase is down.

import { unstable_rethrow } from "next/navigation";
import { getSupabaseCatalogReader } from "@/lib/supabase/admin";
import { getPublicShows, type PublicShow } from "@/lib/shows";
import { KARL_PROFILE_ID, PORTFOLIO_GALLERY_SLUG } from "@/lib/karlray";
import { MUSIC_DOOR_ALBUMS, type DoorAlbum } from "@/lib/homeDoor";

export type HomeCreator = { name: string; slug: string; avatarUrl: string };

export type HomeData = {
  latestShow: PublicShow | null;
  /** Songs a member can play: published release tracks + clean studio uploads (shows excluded). */
  trackCount: number | null;
  creators: HomeCreator[];
  /** The cover photo of Karl's portfolio gallery, on the Photography door. */
  portfolioPhoto: string | null;
  /** The Music door's covers, in MUSIC_DOOR_ALBUMS order. */
  doorAlbums: DoorAlbum[];
  /** The "This week" single, read live so a re-cover or unpublish shows up here. */
  featuredSingle: HomeRelease | null;
  /** Karl's profile photo for "Karl also wrote the book". */
  karlPhoto: string | null;
};

export type HomeRelease = { title: string; slug: string; artist: string; coverUrl: string };

/** This week's single (RAH's "Life with U", Karl, 26 Dec 2026). Change the slug
 *  to feature another, and add its sample to FEATURED_SAMPLES in homeDoor.ts. */
export const FEATURED_SINGLE_SLUG = "life-with-u";

async function soft<T>(label: string, fallback: T, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (err) {
    unstable_rethrow(err);
    console.error(`homeDoor ${label} failed:`, err);
    return fallback;
  }
}

async function countTracks(): Promise<number | null> {
  const db = getSupabaseCatalogReader();
  const [releaseTracks, studioTracks] = await Promise.all([
    db
      .from("tracks")
      .select("id, release:releases!inner(is_published)", { count: "exact", head: true })
      .eq("is_published", true)
      .eq("release.is_published", true),
    db
      .from("studio_tracks")
      .select("id", { count: "exact", head: true })
      .eq("status", "published")
      .eq("moderation_status", "clean")
      // .neq alone would drop rows whose type is NULL (plain songs).
      .or("type.is.null,type.neq.show"),
  ]);
  if (releaseTracks.error || studioTracks.error) {
    console.error(
      "homeDoor track count error",
      releaseTracks.error?.message,
      studioTracks.error?.message,
    );
    return null;
  }
  return (releaseTracks.count ?? 0) + (studioTracks.count ?? 0);
}

async function loadCreators(): Promise<HomeCreator[]> {
  const { data, error } = await getSupabaseCatalogReader()
    .from("artists")
    .select("name, slug, avatar_url, is_featured, featured_order")
    .eq("is_published", true)
    .not("avatar_url", "is", null)
    .order("is_featured", { ascending: false })
    .order("featured_order", { ascending: true, nullsFirst: false })
    .order("name", { ascending: true })
    .limit(8);
  if (error) throw new Error(error.message);
  return (data ?? [])
    .filter((a) => a.slug && a.avatar_url)
    .map((a) => ({ name: String(a.name), slug: String(a.slug), avatarUrl: String(a.avatar_url) }));
}

async function loadDoorAlbums(): Promise<DoorAlbum[]> {
  const db = getSupabaseCatalogReader();
  const slugs = (from: string) => MUSIC_DOOR_ALBUMS.filter((a) => a.from === from).map((a) => a.slug);
  const [releases, studio] = await Promise.all([
    db
      .from("releases")
      .select("slug, title, cover_art_url")
      .in("slug", slugs("releases"))
      .eq("is_published", true),
    // Studio slugs are only unique per person, so pin these to Karl's.
    db
      .from("studio_albums")
      .select("slug, title, cover_url")
      .in("slug", slugs("studio_albums"))
      .eq("profile_id", KARL_PROFILE_ID),
  ]);
  if (releases.error) throw new Error(releases.error.message);
  if (studio.error) throw new Error(studio.error.message);
  const found = {
    releases: (releases.data ?? []).map((r) => ({ slug: r.slug, title: r.title, cover: r.cover_art_url })),
    studio_albums: (studio.data ?? []).map((r) => ({ slug: r.slug, title: r.title, cover: r.cover_url })),
  };
  return MUSIC_DOOR_ALBUMS.flatMap(({ from, slug, artist }) => {
    const hit = found[from].find((r) => r.slug === slug);
    return hit?.cover ? [{ slug, artist, title: String(hit.title), cover: String(hit.cover) }] : [];
  });
}

async function loadPortfolioPhoto(): Promise<string | null> {
  const db = getSupabaseCatalogReader();
  const { data: g } = await db
    .from("photo_galleries")
    .select("id, cover_image_key")
    .eq("slug", PORTFOLIO_GALLERY_SLUG)
    .eq("is_active", true)
    .maybeSingle();
  if (!g) return null;
  let key = (g.cover_image_key as string | null) ?? null;
  if (!key) {
    const { data: first } = await db
      .from("photo_gallery_images")
      .select("thumbnail_key")
      .eq("gallery_id", g.id)
      .order("order_index", { ascending: true })
      .limit(1)
      .maybeSingle();
    key = (first?.thumbnail_key as string | null) ?? null;
  }
  // Same public, watermarked bucket the /gallery index uses for its cards.
  return key ? db.storage.from("gallery-previews").getPublicUrl(key).data.publicUrl : null;
}

async function loadFeaturedSingle(): Promise<HomeRelease | null> {
  const { data, error } = await getSupabaseCatalogReader()
    .from("releases")
    .select("title, slug, cover_art_url, artist:artists(name)")
    .eq("slug", FEATURED_SINGLE_SLUG)
    .eq("is_published", true)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data?.cover_art_url) return null;
  const artist = Array.isArray(data.artist) ? data.artist[0] : data.artist;
  return {
    title: String(data.title),
    slug: String(data.slug),
    artist: String((artist as { name?: string } | null)?.name ?? ""),
    coverUrl: String(data.cover_art_url),
  };
}

async function loadKarlPhoto(): Promise<string | null> {
  const { data } = await getSupabaseCatalogReader()
    .from("profiles")
    .select("avatar_url")
    .eq("id", KARL_PROFILE_ID)
    .maybeSingle();
  return (data?.avatar_url as string | null) ?? null;
}

export async function getHomeData(): Promise<HomeData> {
  const [shows, trackCount, creators, portfolioPhoto, doorAlbums, featuredSingle, karlPhoto] =
    await Promise.all([
      soft("shows", [] as PublicShow[], getPublicShows),
      soft("track count", null, countTracks),
      soft("creators", [] as HomeCreator[], loadCreators),
      soft("portfolio photo", null, loadPortfolioPhoto),
      soft("door albums", [] as DoorAlbum[], loadDoorAlbums),
      soft("featured single", null, loadFeaturedSingle),
      soft("karl photo", null, loadKarlPhoto),
    ]);
  return {
    latestShow: shows[0] ?? null,
    trackCount,
    creators,
    portfolioPhoto,
    doorAlbums,
    featuredSingle,
    karlPhoto,
  };
}
