import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { fetchPinnedMirrorPosts } from "@/lib/mirrorPinned";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/mirror/feed?cursor=<created_at>_<id>&limit=10
// -------------------------------------------------------------------------
// The scrollable Melori Mirror feed (social video / audio posts). Kept as a
// SEPARATE endpoint from /api/mirror/live so live-room churn never invalidates
// feed pagination.
//
// Pagination is KEYSET (not offset): we page on (created_at DESC, id DESC).
// Offset pagination drifts as new posts arrive at the top; keyset is stable.
//
// 24-HOUR ROTATION (Kimi feed-architecture plan, migration 020): social_videos
// now has expires_at (created_at + 24h via a BEFORE INSERT trigger). We return
// only rows whose expires_at is still in the future, so the Mirror feed rotates
// automatically after 24h. A pg_cron job also sweeps expired rows into
// social_videos_archive every 10 min, so even between sweeps an expired post is
// never shown here.
//
// Public (Karl, 2026-12-29): the Mirror page is open to signed-out visitors
// until Melori has a following, so its next pages must be too, or a stranger's
// scroll would stop after the first 10 posts. It returns exactly what the
// server-rendered page already shows: post fields plus the poster's public
// name, username and avatar. Likes, comments, posting and /api/mirror/live
// (the live-presence row) stay sign-in only.
const MIRROR_SELECT = `id, user_id, title, description, video_url, thumbnail_url,
         likes_count, comments_count, created_at, media_type,
         source, youtube_id, is_vertical,
         user:profiles!social_videos_user_id_fkey(
           id, display_name, username, avatar_url, verified, role
         )`;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 30;

export async function GET(req: NextRequest) {
  try {
    const supabase = getSupabaseAdmin();
    const url = new URL(req.url);

    const limit = Math.min(
      Math.max(
        parseInt(url.searchParams.get("limit") ?? String(DEFAULT_LIMIT), 10) ||
          DEFAULT_LIMIT,
        1,
      ),
      MAX_LIMIT,
    );

    // Cursor format: "<ISO created_at>_<uuid id>" from the last item of the
    // previous page. Absent on the first page.
    const rawCursor = url.searchParams.get("cursor");
    let cursorCreatedAt: string | null = null;
    let cursorId: string | null = null;
    if (rawCursor) {
      const sep = rawCursor.indexOf("_");
      if (sep > 0) {
        cursorCreatedAt = rawCursor.slice(0, sep);
        cursorId = rawCursor.slice(sep + 1);
      }
    }

    let query = supabase
      .from("social_videos")
      .select(MIRROR_SELECT)
      .gt("expires_at", new Date().toISOString()) // 24h rotation filter
      // Pinned posts (migration 106) come only at the head of the first page.
      .is("pinned_at", null)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(limit + 1); // fetch one extra to know if another page exists

    if (cursorCreatedAt && cursorId) {
      // Strict "older than the cursor" comparison, tie-broken by id.
      query = query.or(
        `created_at.lt.${cursorCreatedAt},and(created_at.eq.${cursorCreatedAt},id.lt.${cursorId})`,
      );
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const rows = data ?? [];
    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const last = items[items.length - 1];
    const nextCursor =
      hasMore && last ? `${last.created_at}_${last.id}` : null;

    // First page only: pinned posts are locked at the top of the feed.
    const pinned = rawCursor
      ? []
      : await fetchPinnedMirrorPosts<(typeof items)[number]>(
          supabase,
          MIRROR_SELECT,
        );

    return NextResponse.json(
      { items: [...pinned, ...items], nextCursor },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "failed" },
      { status: 500 },
    );
  }
}
