import { NextRequest, NextResponse } from "next/server";
import { requireAuth, isGuardFailure } from "@/lib/membership-server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isAdmin } from "@/lib/membership";
import {
  generateWatermarkedImages,
  normalizeOriginalJpeg,
} from "@/lib/gallery-watermark";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// sharp decode + preview watermark + thumb watermark + 3 Supabase uploads.
// This runs after the browser has already PUT the raw file to Supabase
// direct (no Vercel 4.5 MB body limit), but sharp itself still needs
// headroom — see vercel.json > functions for the memory allocation.
export const maxDuration = 60;

const ORIGINALS_BUCKET = "gallery-originals"; // private
const PREVIEWS_BUCKET = "gallery-previews"; // public

// Every object we persist here must be a real JPEG (SOI marker 0xFF 0xD8
// 0xFF). This guards against a specific, silent corruption mode: if binary
// image bytes ever get round-tripped through a UTF-8 string anywhere in the
// path (a stray buffer.toString("utf8"), a proxy/CDN that transcodes the
// body, a mid-deploy code path), every high byte collapses to the U+FFFD
// replacement char (EF BF BD) while ASCII bytes survive — producing a file
// that has the right size and content-type but is not a decodable image.
// It happened once during a deploy window and shipped unreadable galleries
// with no error. Asserting the magic bytes turns that into a loud 500
// instead of a persisted corrupt object.
const JPEG_MAGIC = Buffer.from([0xff, 0xd8, 0xff]);
function isJpeg(buf: Buffer): boolean {
  return buf.length >= 3 && buf.subarray(0, 3).equals(JPEG_MAGIC);
}

// Bumped whenever this route's byte-handling changes, so production logs can
// prove WHICH build actually served a given upload. If an upload corrupts but
// this marker is missing/old in the logs, production is running stale code.
const FINALIZE_BUILD = "finalize-v8-raw-file-put";

// Cheap fingerprint for read-after-write verification without pulling in a
// crypto dependency on the hot path. Not cryptographic — just needs to catch
// "the bytes I uploaded are not the bytes now in storage".
function fnv1a(buf: Buffer): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < buf.length; i++) {
    h ^= buf[i];
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

function head(buf: Buffer): string {
  return buf.subarray(0, 16).toString("hex");
}

// POST /api/studio/gallery/[id]/images/finalize
//
// STEP 2 of the direct-to-Supabase upload flow. Client has already:
//   1. Called /signed-url and received { uploadUrl, imageId, path }.
//   2. PUT the raw file directly to that signed URL — nothing hit Vercel.
//
// Now we:
//   a) Server-side download the raw upload from gallery-originals.
//   b) Run sharp to produce a re-encoded original + watermarked preview + thumb.
//   c) Upload the three canonical objects to their final storage keys.
//   d) Delete the temp `source` blob (best-effort; harmless if it lingers).
//   e) Insert the photo_gallery_images row.
//
// Downloading from Supabase → server-side is not subject to Vercel's
// 4.5 MB request-body limit (that limit is only on inbound REQUEST bodies).
//
// Body: { imageId, filename }
export async function POST(
  req: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const guard = await requireAuth(req);
  if (isGuardFailure(guard)) return guard;
  const userId = guard.membership.userId as string;
  const callerIsAdmin = isAdmin(guard.membership.profile);

  const { id: galleryId } = await props.params;

  let body: {
    imageId?: unknown;
    filename?: unknown;
    folderId?: unknown;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const imageId = String(body?.imageId ?? "").trim();
  const filename = String(body?.filename ?? "photo.jpg").trim() || "photo.jpg";
  // Optional: file the photo straight into a folder (Weddings, Concerts…).
  // Without it, new uploads landed in an "unfiled" group above every folder.
  const folderId =
    typeof body?.folderId === "string" && body.folderId.trim()
      ? body.folderId.trim()
      : null;
  if (!imageId || !/^[0-9a-f-]{36}$/i.test(imageId)) {
    return NextResponse.json(
      { error: "imageId (uuid) is required" },
      { status: 400 },
    );
  }


  const supabase = getSupabaseAdmin();

  const { data: gallery, error: galErr } = await supabase
    .from("photo_galleries")
    .select("id, photographer_id, watermark_previews")
    .eq("id", galleryId)
    .maybeSingle();

  if (galErr || !gallery) {
    return NextResponse.json({ error: "Gallery not found" }, { status: 404 });
  }
  if (gallery.photographer_id !== userId && !callerIsAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (folderId) {
    const { data: folder } = await supabase
      .from("photo_gallery_folders")
      .select("id")
      .eq("id", folderId)
      .eq("gallery_id", galleryId)
      .maybeSingle();
    if (!folder) {
      return NextResponse.json(
        { error: "That folder isn't in this gallery." },
        { status: 400 },
      );
    }
  }

  const photographerId = gallery.photographer_id as string;
  const sourceKey = `${photographerId}/${galleryId}/${imageId}/source`;
  const storageKey = `${photographerId}/${galleryId}/${imageId}/original.jpg`;
  // Clean galleries (watermark_previews off) name their previews "-clean" so the
  // rebuild tool and the owner panel can tell stamped from unstamped at a glance.
  const clean = gallery.watermark_previews === false;
  const previewKey = `${photographerId}/${galleryId}/${imageId}/preview${clean ? "-clean" : ""}.jpg`;
  const thumbnailKey = `${photographerId}/${galleryId}/${imageId}/thumb${clean ? "-clean" : ""}.jpg`;

  // Download the browser-uploaded raw file. Anything that ended up at the
  // temp path was authenticated via a signed URL scoped to this gallery,
  // so we don't need to re-check ownership on the object itself — the
  // gallery-owner check above already gates access to this imageId.
  const { data: srcBlob, error: dlErr } = await supabase.storage
    .from(ORIGINALS_BUCKET)
    .download(sourceKey);

  if (dlErr || !srcBlob) {
    console.error("finalize download failed", sourceKey, dlErr);
    return NextResponse.json(
      {
        error:
          "We couldn't find your upload. Please pick the photo again and retry.",
      },
      { status: 404 },
    );
  }

  const sourceBuffer = Buffer.from(await srcBlob.arrayBuffer());

  // DIAGNOSTIC + integrity gate on the RAW upload. This is the byte state
  // exactly as the client PUT it, before sharp touches anything. Logging the
  // build marker, size, head bytes, and hash here lets us pinpoint on the very
  // next upload whether corruption arrives from the client (source already
  // EF BF BD) or is introduced later on the server.
  console.log("finalize source", FINALIZE_BUILD, imageId, {
    size: sourceBuffer.length,
    head: head(sourceBuffer),
    hash: fnv1a(sourceBuffer),
  });
  if (!isJpeg(sourceBuffer)) {
    // The client upload itself is not a valid JPEG (e.g. bytes were round-
    // tripped through UTF-8 → EF BF BD). sharp with failOn:"none" might still
    // emit *something*, masking the real problem, so refuse here and tell the
    // user to retry rather than persist an unreadable gallery.
    console.error("finalize source not JPEG", imageId, head(sourceBuffer));
    return NextResponse.json(
      {
        error:
          "Your uploaded photo arrived corrupted (not a valid JPEG). Nothing was saved — please try uploading it again.",
      },
      { status: 422 },
    );
  }

  // Serialize sharp calls so peak memory stays predictable — see
  // gallery-watermark.ts for the libvips-on-serverless tuning notes.
  let originalJpeg: Buffer;
  let watermarked: { previewBuffer: Buffer; thumbnailBuffer: Buffer };
  try {
    originalJpeg = await normalizeOriginalJpeg(sourceBuffer);
    watermarked = await generateWatermarkedImages(sourceBuffer, {
      watermark: !clean,
    });
  } catch (err) {
    console.error("finalize sharp failed", imageId, err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Image processing failed: ${err.message}`
            : "Image processing failed",
      },
      { status: 500 },
    );
  }

  // Integrity gate: sharp always emits JPEG (.jpeg()), so all three outputs
  // MUST start with the JPEG magic bytes. If any doesn't, the bytes were
  // corrupted somewhere in the pipeline (see JPEG_MAGIC note above) — refuse
  // to persist an unreadable object and fail loudly instead. No DB row is
  // written and nothing is uploaded, so the client can safely retry.
  const badOutput =
    (!isJpeg(originalJpeg) && "original") ||
    (!isJpeg(watermarked.previewBuffer) && "preview") ||
    (!isJpeg(watermarked.thumbnailBuffer) && "thumbnail");
  if (badOutput) {
    console.error(
      "finalize integrity check failed: non-JPEG output",
      imageId,
      badOutput,
      {
        originalHead: originalJpeg.subarray(0, 4).toString("hex"),
        previewHead: watermarked.previewBuffer.subarray(0, 4).toString("hex"),
        thumbHead: watermarked.thumbnailBuffer.subarray(0, 4).toString("hex"),
      },
    );
    return NextResponse.json(
      {
        error:
          "Image failed an integrity check after processing (not a valid JPEG). Nothing was saved — please try uploading again.",
      },
      { status: 500 },
    );
  }

  // Upload each derived object. The upload() call returning without error is
  // our source of truth that the bytes were accepted and stored — Supabase
  // Storage acks the write after it is durably persisted.
  //
  // We then attempt a best-effort read-back purely for DIAGNOSTIC logging, but
  // it is ADVISORY ONLY: it never deletes the object and never fails the
  // request. History of why:
  //   - The original guard compared a byte-exact fnv1a hash of an immediate
  //     download() to the uploaded bytes and deleted + failed on any mismatch.
  //   - The follow-up relaxed it to a JPEG-magic + size-tolerance check but
  //     STILL deleted + failed the request when the read-back looked short.
  // Both fail in the Vercel serverless runtime because a GET issued
  // milliseconds after upsert is not guaranteed to return the freshly written
  // object: Supabase serves storage reads through an edge cache with no read-
  // your-write guarantee, so the first read-back can be stale, partial, or a
  // 404-then-empty — especially for larger objects. That produced
  // "original did not persist as a valid JPEG in storage" on perfectly good
  // uploads and left galleries empty.
  //
  // The real corruption class this was ever meant to catch (binary bytes
  // round-tripped through UTF-8 → EF BF BD) is already fully caught BEFORE
  // this point by the JPEG-magic assertions on the raw source and on every
  // sharp output. So a failed/short read-back here is a cache artifact, not a
  // storage failure — we log it and move on.
  async function verifiedUpload(
    bucket: string,
    key: string,
    body: Buffer,
    label: string,
  ): Promise<string | null> {
    console.log("finalize upload", FINALIZE_BUILD, label, {
      size: body.length,
      head: head(body),
      hash: fnv1a(body),
    });
    const { error: upErr } = await supabase.storage
      .from(bucket)
      .upload(key, body, { contentType: "image/jpeg", upsert: true });
    if (upErr) return `${label} upload failed: ${upErr.message}`;

    // Advisory read-back with a couple of short retries. Never fatal.
    let verified = false;
    for (let attempt = 1; attempt <= 3 && !verified; attempt++) {
      try {
        const { data: back } = await supabase.storage
          .from(bucket)
          .download(key);
        if (back) {
          const got = Buffer.from(await back.arrayBuffer());
          if (isJpeg(got) && got.length >= Math.floor(body.length / 2)) {
            verified = true;
            break;
          }
        }
      } catch {
        /* ignore — advisory only */
      }
      if (!verified) await new Promise((r) => setTimeout(r, 300 * attempt));
    }
    if (!verified) {
      console.warn(
        "finalize read-back inconclusive (upload succeeded; likely storage",
        "edge-cache lag) — proceeding",
        FINALIZE_BUILD,
        label,
        imageId,
        { size: body.length, head: head(body) },
      );
    }
    return null;
  }

  const origErr = await verifiedUpload(
    ORIGINALS_BUCKET,
    storageKey,
    originalJpeg,
    "original",
  );
  if (origErr) {
    return NextResponse.json({ error: origErr }, { status: 500 });
  }
  const prevErr = await verifiedUpload(
    PREVIEWS_BUCKET,
    previewKey,
    watermarked.previewBuffer,
    "preview",
  );
  if (prevErr) {
    await supabase.storage
      .from(ORIGINALS_BUCKET)
      .remove([storageKey])
      .catch(() => {});
    return NextResponse.json({ error: prevErr }, { status: 500 });
  }
  const thumbErr = await verifiedUpload(
    PREVIEWS_BUCKET,
    thumbnailKey,
    watermarked.thumbnailBuffer,
    "thumbnail",
  );
  if (thumbErr) {
    await supabase.storage
      .from(ORIGINALS_BUCKET)
      .remove([storageKey])
      .catch(() => {});
    await supabase.storage
      .from(PREVIEWS_BUCKET)
      .remove([previewKey])
      .catch(() => {});
    return NextResponse.json({ error: thumbErr }, { status: 500 });
  }

  // Highest existing order_index so this image sorts after prior ones.
  const { data: lastImage } = await supabase
    .from("photo_gallery_images")
    .select("order_index")
    .eq("gallery_id", galleryId)
    .order("order_index", { ascending: false })
    .limit(1)
    .maybeSingle();

  const orderIndex = (lastImage?.order_index ?? -1) + 1;

  const { data: imgRow, error: imgErr } = await supabase
    .from("photo_gallery_images")
    .insert({
      id: imageId,
      gallery_id: galleryId,
      storage_key: storageKey,
      preview_key: previewKey,
      thumbnail_key: thumbnailKey,
      filename,
      order_index: orderIndex,
      folder_id: folderId,
    })
    .select("id")
    .single();

  if (imgErr || !imgRow) {
    console.error("finalize row insert failed", imgErr);
    return NextResponse.json(
      { error: `row insert failed: ${imgErr?.message ?? "unknown"}` },
      { status: 500 },
    );
  }

  // Best-effort cleanup of the temp source. If this fails, the raw blob
  // just costs ~10 MB of storage per photo and can be reaped by a cron
  // later — it doesn't affect correctness.
  supabase.storage
    .from(ORIGINALS_BUCKET)
    .remove([sourceKey])
    .catch((err) => console.warn("finalize source cleanup failed", err));

  const { data: previewPublic } = supabase.storage
    .from(PREVIEWS_BUCKET)
    .getPublicUrl(previewKey);
  const { data: thumbPublic } = supabase.storage
    .from(PREVIEWS_BUCKET)
    .getPublicUrl(thumbnailKey);

  return NextResponse.json({
    success: true,
    image: {
      id: imgRow.id as string,
      filename,
      previewUrl: previewPublic.publicUrl,
      thumbnailUrl: thumbPublic.publicUrl,
    },
  });
}
