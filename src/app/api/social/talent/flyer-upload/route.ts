import { NextResponse } from "next/server";
import { requireAuth, isGuardFailure } from "@/lib/membership-server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { canDrop, flyerPathPrefix } from "@/lib/creativeRoles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKET = "covers";
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

// POST /api/social/talent/flyer-upload  body { filename, contentType }
// -> { path, token, publicUrl }. The client uploads straight to storage with
// uploadToSignedUrl, then sends publicUrl with the event drop. Flyers are the
// only upload The Drop takes.
export async function POST(req: Request) {
  const guard = await requireAuth(req);
  if (isGuardFailure(guard)) return guard;
  const userId = guard.membership.userId!;
  const { filename, contentType } = (await req.json().catch(() => ({}))) as {
    filename?: unknown;
    contentType?: unknown;
  };
  if (typeof contentType !== "string" || !ALLOWED.has(contentType)) {
    return NextResponse.json({ error: "Flyers must be a JPG, PNG or WebP image" }, { status: 400 });
  }
  const supabase = getSupabaseAdmin();
  const { data: profile } = await supabase
    .from("profiles")
    .select("creative_roles")
    .eq("id", userId)
    .maybeSingle();
  if (!canDrop(profile?.creative_roles)) {
    return NextResponse.json({ error: "Pick your MM Talent badge first" }, { status: 403 });
  }
  const safe = (typeof filename === "string" ? filename : "flyer").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-60);
  const path = `${flyerPathPrefix(userId)}${Date.now()}_${safe}`;
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data?.token) {
    console.error("flyer signed URL error:", error);
    return NextResponse.json({ error: error?.message ?? "Could not start the upload" }, { status: 500 });
  }
  const { data: pub } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return NextResponse.json({ path, token: data.token, bucket: BUCKET, publicUrl: pub.publicUrl });
}
