import { type NextRequest, NextResponse } from "next/server";
import { isUuid, newCode, photoKey, SCHOOL_BUCKET, VIEW_LINK_SECONDS } from "@/lib/schoolPhotos";
import { ownedAlbum, privateJson, removePhotoFiles, requireSchoolAdmin } from "@/lib/schoolPhotosServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

async function load(req: NextRequest, ctx: Ctx) {
  const guard = await requireSchoolAdmin(req);
  if (guard instanceof NextResponse) return guard;
  const { id } = await ctx.params;
  const album = isUuid(id) ? await ownedAlbum(guard.db, guard.userId, id) : null;
  return album ? { ...guard, album } : privateJson({ error: "Student folder not found" }, 404);
}

// GET → this child's photos, with short-lived thumbnails.
export async function GET(req: NextRequest, ctx: Ctx) {
  const got = await load(req, ctx);
  if (got instanceof NextResponse) return got;
  const { db, album } = got;
  const { data, error } = await db
    .from("school_photos")
    .select("id, filename, status, download_count")
    .eq("album_id", album.id)
    .eq("is_ready", true)
    .order("filename");
  if (error) return privateJson({ error: "Couldn't load these photos." }, 500);
  const photos = data ?? [];
  const { data: links } = photos.length
    ? await db.storage.from(SCHOOL_BUCKET).createSignedUrls(photos.map((p) => photoKey(p.id, "thumb.jpg")), VIEW_LINK_SECONDS)
    : { data: [] };
  return privateJson({ photos: photos.map((p, i) => ({ ...p, thumbUrl: links?.[i]?.signedUrl ?? null })) });
}

// PATCH { active?, newCode?, days? }
export async function PATCH(req: NextRequest, ctx: Ctx) {
  const got = await load(req, ctx);
  if (got instanceof NextResponse) return got;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const update: Record<string, unknown> = {};
  if (typeof body.active === "boolean") update.is_active = body.active;
  if (body.newCode === true) update.code = newCode();
  if (typeof body.days === "number" && body.days >= 1 && body.days <= 365)
    update.expires_at = new Date(Date.now() + Math.round(body.days) * 86_400_000).toISOString();
  if (!Object.keys(update).length) return privateJson({ error: "Nothing to change" }, 400);
  const { data, error } = await got.db
    .from("school_albums")
    .update(update)
    .eq("id", got.album.id)
    .select("id, code, is_active, expires_at")
    .single();
  if (error) return privateJson({ error: "Couldn't save that. Try again." }, 500);
  return privateJson({ album: data });
}

// DELETE → the child's photos and folder, for good. Files go first, so a
// failure never leaves pictures of a child in storage with no record of them.
export async function DELETE(req: NextRequest, ctx: Ctx) {
  const got = await load(req, ctx);
  if (got instanceof NextResponse) return got;
  const { db, album } = got;
  const { data, error } = await db.from("school_photos").select("id").eq("album_id", album.id).limit(1000);
  if (error) return privateJson({ error: "Couldn't delete these photos. Try again." }, 500);
  try {
    await removePhotoFiles(db, (data ?? []).map((p) => p.id as string));
  } catch (err) {
    console.error("school album delete: storage failed", album.id, err);
    return privateJson({ error: "Couldn't delete these photos. Try again." }, 500);
  }
  const { error: delErr } = await db.from("school_albums").delete().eq("id", album.id);
  if (delErr) return privateJson({ error: "Couldn't delete this folder. Try again." }, 500);
  return privateJson({ ok: true });
}
