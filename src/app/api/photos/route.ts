import type { NextRequest } from "next/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import {
  albumToken,
  isAlbumOpen,
  normalizeCode,
  photoKey,
  SCHOOL_BUCKET,
  SCHOOL_COOKIE,
  SCHOOL_COOKIE_PATH,
  SCHOOL_SESSION_SECONDS,
  VIEW_LINK_SECONDS,
} from "@/lib/schoolPhotos";
import { albumByCode, privateJson, visitorAlbum } from "@/lib/schoolPhotosServer";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const cookie = { httpOnly: true, sameSite: "lax", secure: true, path: SCHOOL_COOKIE_PATH } as const;

// POST { code } → opens one child's album in this browser for 12 hours. A wrong,
// expired and switched-off code all get the same answer.
export async function POST(req: NextRequest) {
  const limit = rateLimit(`school-code:${clientIp(req)}`, 20, 20 / 600);
  if (!limit.allowed) return privateJson({ error: "Too many tries. Wait a few minutes and try again." }, 429);
  const body = (await req.json().catch(() => null)) as { code?: unknown } | null;
  const code = normalizeCode(body?.code);
  const db = getSupabaseAdmin();
  try {
    const album = code ? await albumByCode(db, code) : null;
    if (!album || !isAlbumOpen(album))
      return privateJson({ error: "That code didn't work. Check it, or call Karl Ray Photography." }, 404);
    await db.from("school_albums").update({ last_opened_at: new Date().toISOString() }).eq("id", album.id);
    const res = privateJson({ ok: true });
    res.cookies.set(SCHOOL_COOKIE, albumToken(album.id, album.code), { ...cookie, maxAge: SCHOOL_SESSION_SECONDS });
    return res;
  } catch (err) {
    console.error("school code check failed", err);
    return privateJson({ error: "Something went wrong. Try again in a minute." }, 500);
  }
}

// GET → the photos Karl made available to this family. Hidden photos are never
// mentioned, and only watermarked copies are linked here.
export async function GET(req: NextRequest) {
  const db = getSupabaseAdmin();
  try {
    const album = await visitorAlbum(req, db);
    if (!album) return privateJson({ error: "Enter your code" }, 401);
    const { data, error } = await db
      .from("school_photos")
      .select("id, filename, status")
      .eq("album_id", album.id)
      .eq("is_ready", true)
      .in("status", ["proof", "download"])
      .order("filename");
    if (error) throw new Error(error.message);
    const photos = data ?? [];
    const { data: links } = photos.length
      ? await db.storage.from(SCHOOL_BUCKET).createSignedUrls(photos.map((p) => photoKey(p.id, "preview.jpg")), VIEW_LINK_SECONDS)
      : { data: [] };
    return privateJson({
      student: album.student,
      school: album.school,
      expiresAt: album.expires_at,
      photos: photos.map((p, i) => ({
        id: p.id,
        number: i + 1,
        name: String(p.filename).replace(/\.jpe?g$/i, "").replace(/^.*_/, "#"),
        canDownload: p.status === "download",
        url: links?.[i]?.signedUrl ?? null,
      })),
    });
  } catch (err) {
    console.error("school album load failed", err);
    return privateJson({ error: "Something went wrong. Try again in a minute." }, 500);
  }
}

// DELETE → close the album on a shared phone or computer.
export async function DELETE() {
  const res = privateJson({ ok: true });
  res.cookies.set(SCHOOL_COOKIE, "", { ...cookie, maxAge: 0 });
  return res;
}
