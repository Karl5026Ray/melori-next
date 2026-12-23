import { type NextRequest, NextResponse } from "next/server";
import { generateWatermarkedImages, normalizeOriginalJpeg } from "@/lib/gallery-watermark";
import { isUuid, photoKey, SCHOOL_BUCKET } from "@/lib/schoolPhotos";
import { ownedAlbum, privateJson, requireSchoolAdmin } from "@/lib/schoolPhotosServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // memory: vercel.json > functions

// POST → turns the raw upload into the clean full-size file plus watermarked
// proof and thumbnail. All of them stay in the private bucket.
export async function POST(req: NextRequest, ctx: { params: Promise<{ photoId: string }> }) {
  const guard = await requireSchoolAdmin(req);
  if (guard instanceof NextResponse) return guard;
  const { db, userId } = guard;
  const { photoId } = await ctx.params;
  const { data: photo } = isUuid(photoId)
    ? await db.from("school_photos").select("id, album_id").eq("id", photoId).maybeSingle()
    : { data: null };
  const album = photo ? await ownedAlbum(db, userId, photo.album_id) : null;
  if (!photo || !album) return privateJson({ error: "Photo not found" }, 404);

  const bucket = db.storage.from(SCHOOL_BUCKET);
  const source = photoKey(photo.id, "source");
  const { data: blob, error } = await bucket.download(source);
  if (error || !blob) return privateJson({ error: "The upload didn't arrive. Try again." }, 400);
  try {
    const raw = Buffer.from(await blob.arrayBuffer());
    const original = await normalizeOriginalJpeg(raw);
    const { previewBuffer, thumbnailBuffer } = await generateWatermarkedImages(raw);
    for (const [kind, file] of [
      ["original.jpg", original],
      ["preview.jpg", previewBuffer],
      ["thumb.jpg", thumbnailBuffer],
    ] as const) {
      const { error: upErr } = await bucket.upload(photoKey(photo.id, kind), file, { contentType: "image/jpeg", upsert: true });
      if (upErr) throw new Error(upErr.message);
    }
    const { error: rowErr } = await db.from("school_photos").update({ is_ready: true }).eq("id", photo.id);
    if (rowErr) throw new Error(rowErr.message);
  } catch (err) {
    console.error("school photo finalize failed", photo.id, err);
    return privateJson({ error: "This photo couldn't be processed." }, 500);
  }
  await bucket.remove([source]); // best effort; deleting the album removes it too
  return privateJson({ ok: true });
}
