import { type NextRequest, NextResponse } from "next/server";
import { cleanText, isUuid, photoKey, SCHOOL_BUCKET } from "@/lib/schoolPhotos";
import { ownedAlbum, privateJson, requireSchoolAdmin } from "@/lib/schoolPhotosServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_PHOTOS = 200; // per child

// `live` (live backup): the file may already sit in another child's album from the
// same picture day, because the page was reloaded before a fix finished. Move it,
// hidden, so no copy stays with the wrong family.
// POST { filename, replace?, live? } → { photoId, uploadUrl } or { photoId, done: true }.
// `replace` swaps in an edited copy (from Digital Photo Professional).
// The browser then PUTs the file straight to private storage and calls finalize.
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guard = await requireSchoolAdmin(req);
  if (guard instanceof NextResponse) return guard;
  const { db, userId } = guard;
  const { id } = await ctx.params;
  const album = isUuid(id) ? await ownedAlbum(db, userId, id) : null;
  if (!album) return privateJson({ error: "Student folder not found" }, 404);

  const body = (await req.json().catch(() => null)) as { filename?: unknown; replace?: unknown; live?: unknown } | null;
  const filename = cleanText(body?.filename, 200);
  if (!/\.jpe?g$/i.test(filename)) return privateJson({ error: "Only JPEG photos can be uploaded." }, 400);

  const find = async () =>
    (await db.from("school_photos").select("id, is_ready").eq("album_id", album.id).eq("filename", filename).maybeSingle()).data;
  let photo = await find();
  if (!photo && body?.live === true) {
    const { data: stray } = await db
      .from("school_photos")
      .select("id, is_ready, school_albums!inner(owner_id, school, folder)")
      .eq("filename", filename)
      .eq("school_albums.owner_id", userId)
      .eq("school_albums.school", album.school)
      .like("school_albums.folder", "live/%")
      .limit(1)
      .maybeSingle();
    if (stray) {
      const { error: moveErr } = await db.from("school_photos").update({ album_id: album.id, status: "hidden" }).eq("id", stray.id);
      if (moveErr) return privateJson({ error: "Couldn't move this photo." }, 500);
      photo = { id: stray.id, is_ready: stray.is_ready };
    }
  }
  if (photo?.is_ready && body?.replace !== true) return privateJson({ photoId: photo.id, done: true });
  if (!photo) {
    const { count } = await db.from("school_photos").select("id", { count: "exact", head: true }).eq("album_id", album.id);
    if ((count ?? 0) >= MAX_PHOTOS) return privateJson({ error: "This student already has 200 photos." }, 400);
    const { data } = await db.from("school_photos").insert({ album_id: album.id, filename }).select("id, is_ready").single();
    photo = data ?? (await find());
  }
  if (!photo) return privateJson({ error: "Couldn't prepare this photo." }, 500);

  const { data, error } = await db.storage
    .from(SCHOOL_BUCKET)
    .createSignedUploadUrl(photoKey(photo.id, "source"), { upsert: true });
  if (error || !data?.signedUrl) return privateJson({ error: "Couldn't prepare this photo." }, 500);
  return privateJson({ photoId: photo.id, uploadUrl: data.signedUrl });
}
