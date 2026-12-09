// Server side of ♪ likes (see src/lib/musicLikes.ts and migration 111).
// Everything goes through the service role: music_likes has no client
// policies, so this module is the only reader and writer.

import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { likeKey, type LikeTarget } from "@/lib/musicLikes";

/** key -> like count. Keys with no likes are absent. Never throws. */
export async function getLikeCounts(keys: string[]): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (keys.length === 0) return counts;
  const { data, error } = await getSupabaseAdmin().rpc("music_like_counts", { p_keys: keys });
  if (error) {
    console.error("music_like_counts error", error.message);
    return counts;
  }
  for (const row of (data as Array<{ key: string; likes: number | string }> | null) ?? []) {
    counts.set(row.key, Number(row.likes) || 0);
  }
  return counts;
}

/** Which of `keys` this member has liked. Never throws. */
export async function getLikedKeys(profileId: string, keys: string[]): Promise<Set<string>> {
  const liked = new Set<string>();
  if (!profileId || keys.length === 0) return liked;
  const ids = Array.from(new Set(keys.map((k) => k.slice(k.indexOf(":") + 1))));
  const { data, error } = await getSupabaseAdmin()
    .from("music_likes")
    .select("item_kind, item_id")
    .eq("profile_id", profileId)
    .in("item_id", ids);
  if (error) {
    console.error("getLikedKeys error", error.message);
    return liked;
  }
  const wanted = new Set(keys);
  for (const row of (data as Array<{ item_kind: string; item_id: string }> | null) ?? []) {
    const k = `${row.item_kind}:${row.item_id}`;
    if (wanted.has(k)) liked.add(k);
  }
  return liked;
}

/** Most-liked keys over the last `days` days, best first. Never throws. */
export async function getTopLikedKeys(days = 7, limit = 12): Promise<string[]> {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await getSupabaseAdmin().rpc("music_likes_top", {
    p_since: since,
    p_limit: limit,
  });
  if (error) {
    console.error("music_likes_top error", error.message);
    return [];
  }
  return ((data as Array<{ key: string }> | null) ?? []).map((r) => r.key);
}

/** True when the item exists and the public can see it, so nobody can like
 *  (or probe for) drafts, removed tracks or made-up ids. */
export async function isLikeableItem(target: LikeTarget): Promise<boolean> {
  const db = getSupabaseAdmin();
  if (target.kind === "release") {
    const { data } = await db
      .from("releases")
      .select("id")
      .eq("id", Number(target.id))
      .eq("is_published", true)
      .maybeSingle();
    return !!data;
  }
  if (target.kind === "studio_track") {
    const { data } = await db
      .from("studio_tracks")
      .select("id")
      .eq("id", target.id)
      .eq("status", "published")
      .eq("moderation_status", "clean")
      .maybeSingle();
    return !!data;
  }
  // studio_album: public once it has at least one published, clean track.
  const { data: album } = await db
    .from("studio_albums")
    .select("profile_id, title")
    .eq("id", target.id)
    .maybeSingle();
  if (!album) return false;
  const { data: track } = await db
    .from("studio_tracks")
    .select("id")
    .eq("profile_id", (album as { profile_id: string }).profile_id)
    .eq("album", (album as { title: string }).title)
    .eq("status", "published")
    .eq("moderation_status", "clean")
    .limit(1)
    .maybeSingle();
  return !!track;
}

/** Likes the item if the member hasn't, unlikes it if they have. Returns the
 *  new state and the fresh count. */
export async function toggleLike(
  profileId: string,
  target: LikeTarget,
): Promise<{ liked: boolean; count: number }> {
  const db = getSupabaseAdmin();
  const key = likeKey(target.kind, target.id);

  const { data: existing, error: readErr } = await db
    .from("music_likes")
    .select("id")
    .eq("profile_id", profileId)
    .eq("item_kind", target.kind)
    .eq("item_id", target.id)
    .maybeSingle();
  if (readErr) throw new Error(readErr.message);

  let liked: boolean;
  if (existing) {
    const { error } = await db.from("music_likes").delete().eq("id", (existing as { id: string }).id);
    if (error) throw new Error(error.message);
    liked = false;
  } else {
    const { error } = await db
      .from("music_likes")
      .insert({ profile_id: profileId, item_kind: target.kind, item_id: target.id });
    // 23505: a double tap already inserted it — liked is the right end state.
    if (error && error.code !== "23505") throw new Error(error.message);
    liked = true;
  }

  const counts = await getLikeCounts([key]);
  return { liked, count: counts.get(key) ?? 0 };
}
