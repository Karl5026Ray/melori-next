import type { NextRequest } from "next/server";
import { DOWNLOAD_LINK_SECONDS, isUuid, photoKey, SCHOOL_BUCKET } from "@/lib/schoolPhotos";
import { privateJson, visitorAlbum } from "@/lib/schoolPhotosServer";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET → { url }: the clean full-size file, only for a photo in this family's own
// album that Karl marked "download".
export async function GET(req: NextRequest, ctx: { params: Promise<{ photoId: string }> }) {
  const { photoId } = await ctx.params;
  const db = getSupabaseAdmin();
  try {
    const album = await visitorAlbum(req, db);
    if (!album) return privateJson({ error: "Enter your code again." }, 401);
    const { data: photo } = isUuid(photoId)
      ? await db
          .from("school_photos")
          .select("id, filename, download_count")
          .eq("id", photoId)
          .eq("album_id", album.id)
          .eq("is_ready", true)
          .eq("status", "download")
          .maybeSingle()
      : { data: null };
    if (!photo) return privateJson({ error: "This photo isn't available to download." }, 404);
    const name = String(photo.filename).replace(/[^\w.\- ]+/g, "_");
    const { data, error } = await db.storage
      .from(SCHOOL_BUCKET)
      .createSignedUrl(photoKey(photo.id, "original.jpg"), DOWNLOAD_LINK_SECONDS, { download: name });
    if (error || !data?.signedUrl) throw new Error(error?.message ?? "no link");
    await db.from("school_photos").update({ download_count: (photo.download_count ?? 0) + 1 }).eq("id", photo.id);
    return privateJson({ url: data.signedUrl });
  } catch (err) {
    console.error("school photo download failed", photoId, err);
    return privateJson({ error: "Couldn't prepare the download. Try again." }, 500);
  }
}
