import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { requireAuth, isGuardFailure } from "@/lib/membership-server";
import { isBlockedBetween } from "@/lib/blocks";
import { placeholderIdRange } from "@/lib/profileSetup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/social/profile/<username>
// Signed-in read of another member's profile (used by /social/profile/[username]).
// Sign-in required (401 otherwise). We also return whether they follow this member
// and whether a block exists in either direction (so the UI can hide follow).
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ username: string }> },
) {
  const guard = await requireAuth(req);
  if (isGuardFailure(guard)) return guard;
  const { username } = await params;
  const uname = (username ?? "").trim();
  if (!uname) {
    return NextResponse.json({ error: "username is required" }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  // Case-insensitive match: usernames are stored with mixed case (e.g.
  // "BubbaJ"), so an exact/lowercased .eq() would 404 on any capitalized
  // handle. ilike with the value escaped for LIKE wildcards matches exactly
  // but case-insensitively. limit(1) guards against the rare collision.
  const likeSafe = uname.replace(/[%_\\]/g, (m) => `\\${m}`);
  const columns =
    "id, username, display_name, avatar_url, role, bio, verified, followers_count, following_count, social_links, status, creative_roles, page_radio";
  const { data: profiles } = await supabase
    .from("profiles")
    .select(columns)
    .ilike("username", likeSafe)
    .limit(1);
  let profile = profiles?.[0] ?? null;

  // Migration 118 gave Apple/Google sign-ups a real handle. A link shared
  // while they were still @user_c100fab9 resolves by the id prefix that
  // placeholder was built from.
  const range = placeholderIdRange(uname);
  if (!profile && range) {
    const { data: byId } = await supabase
      .from("profiles")
      .select(columns)
      .gte("id", range.from)
      .lte("id", range.to)
      .limit(2);
    if (byId?.length === 1) profile = byId[0];
  }

  if (!profile || (profile.status && profile.status !== "active")) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  // Caller identity comes from the sign-in guard above.
  const viewerId: string | null = guard.membership.userId;

  let following = false;
  let blocked = false;
  const isSelf = viewerId === profile.id;

  if (viewerId && !isSelf) {
    const [{ data: rel }, isBlocked] = await Promise.all([
      supabase
        .from("follows")
        .select("follower_id")
        .eq("follower_id", viewerId)
        .eq("following_id", profile.id)
        .maybeSingle(),
      isBlockedBetween(supabase, viewerId, profile.id),
    ]);
    following = !!rel;
    blocked = isBlocked;
  }

  // Mutual invisibility: if a block exists in EITHER direction, neither party
  // may see the other's profile. We 404 (rather than 403) so the endpoint
  // reveals nothing about whether the member exists — the blocked user should
  // not be able to tell they've been blocked vs. the account being gone.
  if (blocked) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  // Never leak the internal status field to the client.
  const { status: _status, ...publicProfile } = profile;
  void _status;

  return NextResponse.json({
    profile: publicProfile,
    viewer: { isSelf, following, blocked, signedIn: !!viewerId },
  });
}
