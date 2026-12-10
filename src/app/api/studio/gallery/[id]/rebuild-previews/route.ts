import { NextRequest, NextResponse } from "next/server";
import { requireAuth, isGuardFailure } from "@/lib/membership-server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isAdmin } from "@/lib/membership";
import { generateWatermarkedImages } from "@/lib/gallery-watermark";
import { cleanPreviewKeys, isCleanPreviewKey } from "@/lib/gallery-clean";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ORIGINALS_BUCKET = "gallery-originals";
const PREVIEWS_BUCKET = "gallery-previews";
// Small batches keep each call well inside the 60 s function limit; the owner
// panel calls again with next_cursor until done.
const BATCH = 6;

// POST /api/studio/gallery/<id>/rebuild-previews   body { cursor?: string }
//
// Karl, 9 Dec 2026: take the watermark off every image on the PUBLIC
// photography page. Rebuilds each photo's preview + thumbnail from its clean
// private original, with no stamp, under new "-clean" keys (so no cached
// watermarked copy is ever served for the new URL), then points the row at them.
//
// Guards:
//  - owner of the gallery, or an admin
//  - ONLY galleries with watermark_previews = false (migration 115 switches off
//    the portfolio alone), so private client galleries can never be stripped
//  - never "cleans" pixels: a photo whose original is missing is reported back
//    for Karl, not patched
//
// -> { processed, failed: [{ id, filename, folder, reason }], next_cursor, done, remaining }
export async function POST(
  req: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const guard = await requireAuth(req);
  if (isGuardFailure(guard)) return guard;
  const userId = guard.membership.userId as string;
  const { id: galleryId } = await props.params;
  const body = (await req.json().catch(() => ({}))) as { cursor?: unknown };
  const cursor = typeof body.cursor === "string" && /^[0-9a-f-]{36}$/i.test(body.cursor) ? body.cursor : null;

  const supabase = getSupabaseAdmin();
  const { data: gallery } = await supabase
    .from("photo_galleries")
    .select("id, photographer_id, watermark_previews, cover_image_key")
    .eq("id", galleryId)
    .maybeSingle();
  if (!gallery) return NextResponse.json({ error: "Gallery not found" }, { status: 404 });
  if (gallery.photographer_id !== userId && !isAdmin(guard.membership.profile)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (gallery.watermark_previews !== false) {
    return NextResponse.json(
      { error: "This gallery keeps its watermark. Only galleries switched to clean previews can be rebuilt." },
      { status: 409 },
    );
  }

  let q = supabase
    .from("photo_gallery_images")
    .select("id, filename, storage_key, preview_key, thumbnail_key, folder:photo_gallery_folders(name)")
    .eq("gallery_id", galleryId)
    .order("id", { ascending: true })
    .limit(BATCH);
  if (cursor) q = q.gt("id", cursor);
  const { data: rows, error } = await q;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const failed: { id: string; filename: string | null; folder: string | null; reason: string }[] = [];
  let processed = 0;

  for (const row of rows ?? []) {
    const folder = (row.folder as { name?: string } | null)?.name ?? null;
    if (isCleanPreviewKey(row.preview_key) && isCleanPreviewKey(row.thumbnail_key)) continue;
    const fail = (reason: string) => failed.push({ id: row.id, filename: row.filename, folder, reason });

    if (!row.storage_key) {
      fail("no clean original on file");
      continue;
    }
    const { data: blob, error: dlErr } = await supabase.storage.from(ORIGINALS_BUCKET).download(row.storage_key);
    if (dlErr || !blob) {
      fail("clean original could not be found");
      continue;
    }
    try {
      const source = Buffer.from(await blob.arrayBuffer());
      const { previewBuffer, thumbnailBuffer } = await generateWatermarkedImages(source, { watermark: false });
      const keys = cleanPreviewKeys(row.preview_key, row.thumbnail_key);
      for (const [key, buf] of [
        [keys.preview, previewBuffer],
        [keys.thumbnail, thumbnailBuffer],
      ] as const) {
        const { error: upErr } = await supabase.storage
          .from(PREVIEWS_BUCKET)
          .upload(key, buf, { contentType: "image/jpeg", upsert: true, cacheControl: "31536000" });
        if (upErr) throw new Error(upErr.message);
      }
      const { error: updErr } = await supabase
        .from("photo_gallery_images")
        .update({ preview_key: keys.preview, thumbnail_key: keys.thumbnail })
        .eq("id", row.id);
      if (updErr) throw new Error(updErr.message);
      // The gallery cover is stored as a preview/thumbnail key; follow the photo
      // to its clean copy so cover cards don't stay stamped.
      const coverNext =
        gallery.cover_image_key === row.thumbnail_key
          ? keys.thumbnail
          : gallery.cover_image_key === row.preview_key
            ? keys.preview
            : null;
      if (coverNext) {
        const { error: covErr } = await supabase
          .from("photo_galleries")
          .update({ cover_image_key: coverNext })
          .eq("id", galleryId);
        if (covErr) throw new Error(covErr.message);
        gallery.cover_image_key = coverNext;
      }
      processed++;
    } catch (e) {
      fail(`could not rebuild: ${(e as Error).message}`.slice(0, 200));
    }
  }

  const last = rows && rows.length ? rows[rows.length - 1].id : null;
  const done = !rows || rows.length < BATCH;

  const { data: all } = await supabase
    .from("photo_gallery_images")
    .select("preview_key, thumbnail_key")
    .eq("gallery_id", galleryId);
  const remaining = (all ?? []).filter(
    (r) => !(isCleanPreviewKey(r.preview_key) && isCleanPreviewKey(r.thumbnail_key)),
  ).length;

  return NextResponse.json({ processed, failed, next_cursor: done ? null : last, done, remaining });
}
