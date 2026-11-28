import type { SupabaseClient } from "@supabase/supabase-js";

// Pinned Mirror posts (migration 106). A pinned post is locked at the top of
// the feed: it is listed first, newest pin first, and is left out of the normal
// created_at-ordered keyset pages so it never shows up twice. Its expires_at is
// 'infinity', so the usual `expires_at > now()` filter still passes it and the
// rotation sweep never archives it.

// Postgres accepts 'infinity' for timestamptz; Supabase returns it as the
// string "infinity".
export const PINNED_EXPIRY = "infinity";
// Unpinning restores the normal member-post lifetime (migration 101: 21 days).
export const UNPINNED_LIFETIME_MS = 21 * 24 * 60 * 60 * 1000;

export const MAX_PINNED = 5;

export async function fetchPinnedMirrorPosts<T>(
  supabase: SupabaseClient,
  select: string,
): Promise<T[]> {
  const { data, error } = await supabase
    .from("social_videos")
    .select(select)
    .not("pinned_at", "is", null)
    .order("pinned_at", { ascending: false })
    .limit(MAX_PINNED);
  if (error) {
    // Non-fatal: the feed still renders without its pinned posts.
    console.error("Mirror pinned posts error:", error.message);
    return [];
  }
  return (data as T[] | null) ?? [];
}
