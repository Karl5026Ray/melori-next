import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/membership";
import { isGuardFailure, requireAuth } from "@/lib/membership-server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  FILE_KINDS,
  SCHOOL_BUCKET,
  SCHOOL_COOKIE,
  isAlbumOpen,
  isTokenValid,
  photoKey,
  tokenAlbumId,
} from "@/lib/schoolPhotos";

type Db = ReturnType<typeof getSupabaseAdmin>;

export interface SchoolAlbum {
  id: string;
  owner_id: string;
  school: string;
  folder: string;
  student: string;
  grade: string;
  teacher: string;
  code: string;
  is_active: boolean;
  expires_at: string;
  last_opened_at: string | null;
}

const ALBUM_COLUMNS =
  "id, owner_id, school, folder, student, grade, teacher, code, is_active, expires_at, last_opened_at";

export function privateJson(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" },
  });
}

/** Children's photos: only Melori admins (Karl) can upload or manage them. */
export async function requireSchoolAdmin(req: Request): Promise<{ userId: string; db: Db } | NextResponse> {
  const guard = await requireAuth(req);
  if (isGuardFailure(guard)) return guard;
  if (!isAdmin(guard.membership.profile)) return privateJson({ error: "Not available" }, 403);
  return { userId: guard.membership.userId as string, db: getSupabaseAdmin() };
}

export async function ownedAlbum(db: Db, userId: string, id: string): Promise<SchoolAlbum | null> {
  const { data } = await db.from("school_albums").select(ALBUM_COLUMNS).eq("id", id).eq("owner_id", userId).maybeSingle();
  return (data as SchoolAlbum | null) ?? null;
}

export async function albumByCode(db: Db, code: string): Promise<SchoolAlbum | null> {
  const { data, error } = await db.from("school_albums").select(ALBUM_COLUMNS).eq("code", code).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as SchoolAlbum | null) ?? null;
}

/** The album this family's cookie opens, checked against the database each time. */
export async function visitorAlbum(req: NextRequest, db: Db): Promise<SchoolAlbum | null> {
  const token = req.cookies.get(SCHOOL_COOKIE)?.value;
  const id = tokenAlbumId(token);
  if (!id) return null;
  const { data, error } = await db.from("school_albums").select(ALBUM_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  const album = data as SchoolAlbum | null;
  return album && isAlbumOpen(album) && isTokenValid(token, album.id, album.code) ? album : null;
}

/** Remove every stored file for these photos. Throws if storage refuses. */
export async function removePhotoFiles(db: Db, photoIds: string[]): Promise<void> {
  const keys = photoIds.flatMap((id) => FILE_KINDS.map((kind) => photoKey(id, kind)));
  for (let i = 0; i < keys.length; i += 400) {
    const { error } = await db.storage.from(SCHOOL_BUCKET).remove(keys.slice(i, i + 400));
    if (error) throw new Error(error.message);
  }
}
