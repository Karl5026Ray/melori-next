import { type NextRequest, NextResponse } from "next/server";
import { isUuid, PHOTO_STATUSES, type PhotoStatus } from "@/lib/schoolPhotos";
import { ownedAlbum, privateJson, requireSchoolAdmin } from "@/lib/schoolPhotosServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// PATCH { albumId, photoIds, status } → mark photos hidden, proof or download.
// PATCH { albumId, photoIds, toAlbumId } → move them to another child, hidden
// again, so a photo filed under the wrong child is never shown to the new family
// before Karl looks at it.
export async function PATCH(req: NextRequest) {
  const guard = await requireSchoolAdmin(req);
  if (guard instanceof NextResponse) return guard;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const ids = Array.isArray(body?.photoIds) ? body.photoIds : [];
  const status = body?.status as PhotoStatus;
  const move = body?.toAlbumId !== undefined;
  if (!isUuid(body?.albumId) || !ids.length || ids.length > 200 || !ids.every(isUuid) || (move ? !isUuid(body?.toAlbumId) : !PHOTO_STATUSES.includes(status)))
    return privateJson({ error: "Invalid request" }, 400);
  const album = await ownedAlbum(guard.db, guard.userId, body.albumId);
  if (!album) return privateJson({ error: "Student folder not found" }, 404);
  const target = move ? await ownedAlbum(guard.db, guard.userId, body.toAlbumId as string) : null;
  if (move && !target) return privateJson({ error: "Student folder not found" }, 404);
  const { data, error } = await guard.db
    .from("school_photos")
    .update(target ? { album_id: target.id, status: "hidden" } : { status })
    .eq("album_id", album.id) // an id from another child's folder changes nothing
    .in("id", ids)
    .select("id");
  if (error?.code === "23505") return privateJson({ error: "That student already has a photo with this name." }, 409);
  if (error) return privateJson({ error: "Couldn't save that. Try again." }, 500);
  return privateJson({ updated: data?.length ?? 0 });
}
