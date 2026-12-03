import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { resolveAudioUrl } from "@/lib/supabase/storagePath";
import { FEATURED_SINGLE_SLUG } from "@/lib/homeDoor.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/door/featured-single — this week's single, playable WITHOUT an
// account (Karl, 2 Dec 2026: "I need it to play even when not signed in").
//
// A deliberate, narrow exception to "music is free, but not anonymous"
// (/api/tracks/[id]/stream answers 401 to strangers). It takes NO id: it can
// only ever sign the one track on FEATURED_SINGLE_SLUG, so it cannot be used
// to pull the rest of the catalog. It answers with a redirect to a short-lived
// signed URL, so the shared player can use it directly as an <audio> src.
// No listen is logged: anonymous plays would only pad the counts.
const EXPIRES_IN = 1800;

export async function GET() {
  try {
    const db = getSupabaseAdmin();
    const { data, error } = await db
      .from("tracks")
      .select("audio_url, preview_url, release:releases!inner(slug, is_published)")
      .eq("release.slug", FEATURED_SINGLE_SLUG)
      .eq("release.is_published", true)
      .eq("is_published", true)
      .eq("moderation_status", "clean")
      .order("track_number", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    const path = data?.audio_url ?? data?.preview_url;
    if (!path) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const url = await resolveAudioUrl(db, "audio-files", path, EXPIRES_IN);
    if (!url) throw new Error("could not sign the featured single");
    const res = NextResponse.redirect(url, 302);
    res.headers.set("Cache-Control", "no-store");
    return res;
  } catch (err) {
    console.error("GET /api/door/featured-single failed:", err);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
