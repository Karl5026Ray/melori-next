import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import {
  requireAdmin,
  isAdminGuardFailure,
  logAdminAction,
} from "@/lib/admin-panel";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  MAX_PINNED,
  PINNED_EXPIRY,
  UNPINNED_LIFETIME_MS,
} from "@/lib/mirrorPinned";
import {
  archiveAndDeleteSocialVideo,
  DELETABLE_COLUMNS,
} from "@/lib/social-video-delete";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// DELETE /api/admin/mirror/[id] — remove ANY Mirror post.
//
// Same archive-then-delete path as the owner route, but gated on
// profiles.role='admin' (requireAdmin) with no ownership scope, and it writes an
// admin_activity_logs row so a takedown is attributable.
export async function DELETE(
  req: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const admin = await requireAdmin(req);
  if (isAdminGuardFailure(admin)) return admin;

  const supabase = getSupabaseAdmin();

  const { data: row, error: fetchError } = await supabase
    .from("social_videos")
    .select(DELETABLE_COLUMNS)
    .eq("id", params.id)
    .maybeSingle();

  if (fetchError) {
    return NextResponse.json({ error: fetchError.message }, { status: 500 });
  }
  if (!row) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  const { error, storageErrors } = await archiveAndDeleteSocialVideo(
    supabase,
    row,
    null,
  );
  if (error) {
    return NextResponse.json({ error }, { status: 500 });
  }

  await logAdminAction(admin, {
    action: "delete",
    targetType: "mirror_post",
    targetId: row.id,
    details: { author_id: row.user_id, source: row.source ?? "upload" },
  });

  revalidatePath("/");
  revalidatePath("/social/video");
  revalidatePath("/social/mirror");

  return NextResponse.json({
    success: true,
    storageErrors: storageErrors.length ? storageErrors : undefined,
  });
}

// PATCH /api/admin/mirror/[id] — pin or unpin a Mirror post (migration 106).
//
// Body: { pinned: boolean }. A pinned post is locked at the top of Mirror and
// its expires_at becomes 'infinity', so it never rotates out. Unpinning gives
// it a fresh 21-day expiry from now rather than expiring it on the spot.
export async function PATCH(
  req: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const admin = await requireAdmin(req);
  if (isAdminGuardFailure(admin)) return admin;

  const body = await req.json().catch(() => ({}) as Record<string, unknown>);
  if (typeof body.pinned !== "boolean") {
    return NextResponse.json({ error: "pinned must be true or false" }, { status: 400 });
  }
  const pinned = body.pinned;

  const supabase = getSupabaseAdmin();

  if (pinned) {
    const { count, error: countError } = await supabase
      .from("social_videos")
      .select("id", { count: "exact", head: true })
      .not("pinned_at", "is", null)
      .neq("id", params.id);
    if (countError) {
      return NextResponse.json({ error: countError.message }, { status: 500 });
    }
    if ((count ?? 0) >= MAX_PINNED) {
      return NextResponse.json(
        { error: `Only ${MAX_PINNED} posts can be pinned. Unpin one first.` },
        { status: 409 },
      );
    }
  }

  const { data, error } = await supabase
    .from("social_videos")
    .update(
      pinned
        ? { pinned_at: new Date().toISOString(), expires_at: PINNED_EXPIRY }
        : {
            pinned_at: null,
            expires_at: new Date(Date.now() + UNPINNED_LIFETIME_MS).toISOString(),
          },
    )
    .eq("id", params.id)
    .select("id, pinned_at, expires_at")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  await logAdminAction(admin, {
    action: pinned ? "pin" : "unpin",
    targetType: "mirror_post",
    targetId: data.id,
  });

  revalidatePath("/");
  revalidatePath("/social/video");
  revalidatePath("/social/mirror");

  return NextResponse.json({ success: true, post: data });
}
