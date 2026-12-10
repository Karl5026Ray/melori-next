import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { requireAuth, isGuardFailure } from "@/lib/membership-server";
import { songPath, songUrl } from "@/lib/songLinks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/social/talent/my-songs
//
// The signed-in member's own published songs, each with its public link, for
// the Drop's song picker and the copy-link buttons (Karl, 10 Dec 2026). Same
// publish + moderation gates as the radio pool, so a link listed here always
// opens a page that plays.
//   * catalog songs: tracks on published releases of artists this profile owns
//     (their link forwards to the album page)
//   * Studio uploads: studio_tracks this profile uploaded (not radio shows)

type Song = {
  key: string;
  title: string;
  artist: string | null;
  cover: string | null;
  path: string;
  url: string;
};

export async function GET(req: NextRequest) {
  const guard = await requireAuth(req);
  if (isGuardFailure(guard)) return guard;
  const uid = guard.membership.userId;
  if (!uid) return NextResponse.json({ error: "Sign in required" }, { status: 401 });

  const db = getSupabaseAdmin();
  const songs: Song[] = [];

  const { data: artists } = await db.from("artists").select("id, name").eq("profile_id", uid);
  const artistIds = (artists ?? []).map((a) => a.id as number);
  const artistName = new Map((artists ?? []).map((a) => [a.id as number, (a.name as string) ?? null]));

  if (artistIds.length) {
    const { data: releases } = await db
      .from("releases")
      .select("id, slug, title, cover_art_url, artist_id")
      .in("artist_id", artistIds)
      .eq("is_published", true);
    const relById = new Map((releases ?? []).map((r) => [r.id as number, r]));
    if (relById.size) {
      const { data: tracks } = await db
        .from("tracks")
        .select("id, title, release_id, track_number")
        .in("release_id", [...relById.keys()])
        .eq("is_published", true)
        .or("moderation_status.is.null,moderation_status.eq.clean")
        .order("release_id")
        .order("track_number");
      for (const t of tracks ?? []) {
        const rel = relById.get(t.release_id as number);
        const path = songPath({ sourceType: "legacy", id: t.id as number });
        if (!rel || !path) continue;
        songs.push({
          key: `legacy:${t.id}`,
          title: (t.title as string) ?? "Untitled",
          artist: artistName.get(rel.artist_id as number) ?? null,
          cover: (rel.cover_art_url as string) ?? null,
          path,
          url: songUrl(path),
        });
      }
    }
  }

  const { data: studio } = await db
    .from("studio_tracks")
    .select("id, title, artist, cover_url")
    .eq("profile_id", uid)
    .eq("status", "published")
    .eq("moderation_status", "clean")
    .or("type.is.null,type.neq.show")
    .order("created_at", { ascending: false });
  for (const t of studio ?? []) {
    const path = songPath({ sourceType: "studio", id: t.id as string });
    if (!path) continue;
    songs.push({
      key: `studio:${t.id}`,
      title: (t.title as string) ?? "Untitled",
      artist: (t.artist as string) ?? null,
      cover: (t.cover_url as string) ?? null,
      path,
      url: songUrl(path),
    });
  }

  return NextResponse.json({ songs });
}
