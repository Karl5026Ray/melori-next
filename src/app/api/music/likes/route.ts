import { NextRequest, NextResponse } from "next/server";
import {
  getRequestMembership,
  isGuardFailure,
  requireAuth,
} from "@/lib/membership-server";
import { likeKey, parseLikeKey, parseLikeKeyList } from "@/lib/musicLikes";
import {
  getLikeCounts,
  getLikedKeys,
  isLikeableItem,
  toggleLike,
} from "@/lib/musicLikes.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

// GET /api/music/likes?keys=release:12,studio_album:<uuid>,...
// Counts for every key (anyone may read), plus which ones the caller has
// liked when a signed-in caller sends their token. Keys with no likes are
// left out of `counts`.
export async function GET(req: NextRequest) {
  const keys = parseLikeKeyList(req.nextUrl.searchParams.get("keys"));
  if (keys.length === 0) {
    return NextResponse.json({ counts: {}, liked: [] }, { headers: NO_STORE });
  }

  const [counts, membership] = await Promise.all([
    getLikeCounts(keys),
    getRequestMembership(req),
  ]);
  const liked = membership.userId
    ? Array.from(await getLikedKeys(membership.userId, keys))
    : [];

  return NextResponse.json(
    { counts: Object.fromEntries(counts), liked },
    { headers: NO_STORE },
  );
}

// POST /api/music/likes  { key: "studio_track:<uuid>" }
// Toggles the signed-in caller's ♪ on one public item.
export async function POST(req: NextRequest) {
  const guard = await requireAuth(req);
  if (isGuardFailure(guard)) return guard;
  const userId = guard.membership.userId as string;

  const body = (await req.json().catch(() => null)) as { key?: unknown } | null;
  const target = parseLikeKey(body?.key);
  if (!target) {
    return NextResponse.json({ error: "Unknown item" }, { status: 400 });
  }
  if (!(await isLikeableItem(target))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  try {
    const result = await toggleLike(userId, target);
    return NextResponse.json(
      { key: likeKey(target.kind, target.id), ...result },
      { headers: NO_STORE },
    );
  } catch (err) {
    console.error("music like toggle error", err);
    return NextResponse.json({ error: "Could not save your like" }, { status: 500 });
  }
}
