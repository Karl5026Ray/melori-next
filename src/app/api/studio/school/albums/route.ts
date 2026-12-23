import type { NextRequest } from "next/server";
import { cleanText, newCode } from "@/lib/schoolPhotos";
import { privateJson, requireSchoolAdmin } from "@/lib/schoolPhotosServer";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PAGE = 1000; // Supabase returns at most 1,000 rows per request
const COLUMNS = "id, school, folder, student, grade, teacher, code, is_active, expires_at, last_opened_at";

// GET /api/studio/school/albums → every child's album with photo counts.
export async function GET(req: NextRequest) {
  const guard = await requireSchoolAdmin(req);
  if (guard instanceof NextResponse) return guard;
  const { db, userId } = guard;

  const albums: Record<string, unknown>[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db.from("school_albums").select(COLUMNS).eq("owner_id", userId).order("id").range(from, from + PAGE - 1);
    if (error) return privateJson({ error: "Couldn't load your school albums." }, 500);
    albums.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) break;
  }
  const counts = new Map<string, { hidden: number; proof: number; download: number }>();
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from("school_photos")
      .select("id, album_id, status, school_albums!inner(owner_id)")
      .eq("school_albums.owner_id", userId)
      .eq("is_ready", true)
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) return privateJson({ error: "Couldn't load your school photos." }, 500);
    for (const p of data ?? []) {
      const c = counts.get(p.album_id) ?? { hidden: 0, proof: 0, download: 0 };
      c[p.status as keyof typeof c] += 1;
      counts.set(p.album_id, c);
    }
    if ((data?.length ?? 0) < PAGE) break;
  }
  return privateJson({
    albums: albums.map((a) => ({ ...a, counts: counts.get(a.id as string) ?? { hidden: 0, proof: 0, download: 0 } })),
  });
}

// POST { school, folder, student, grade, teacher, days } → { album }
// Uploading the same folder again returns the same album and the same code.
export async function POST(req: NextRequest) {
  const guard = await requireSchoolAdmin(req);
  if (guard instanceof NextResponse) return guard;
  const { db, userId } = guard;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;

  const row = {
    owner_id: userId,
    school: cleanText(body?.school, 120),
    folder: cleanText(body?.folder, 300),
    student: cleanText(body?.student, 160),
    grade: cleanText(body?.grade, 60),
    teacher: cleanText(body?.teacher, 120),
  };
  if (!row.school || !row.folder || !row.student) return privateJson({ error: "School and student are required." }, 400);
  const days = Math.min(365, Math.max(1, Math.round(Number(body?.days)) || 60));

  const existing = async () =>
    (await db.from("school_albums").select(COLUMNS).eq("owner_id", userId).eq("school", row.school).eq("folder", row.folder).maybeSingle()).data;
  const found = await existing();
  if (found) {
    // A spare card gets its real name after picture day, so keep names current.
    if (found.student !== row.student || found.grade !== row.grade || found.teacher !== row.teacher)
      await db.from("school_albums").update({ student: row.student, grade: row.grade, teacher: row.teacher }).eq("id", found.id);
    return privateJson({ album: found });
  }

  for (let tries = 0; tries < 3; tries++) {
    const { data, error } = await db
      .from("school_albums")
      .insert({ ...row, code: newCode(), expires_at: new Date(Date.now() + days * 86_400_000).toISOString() })
      .select(COLUMNS)
      .single();
    if (data) return privateJson({ album: data });
    if (error?.code !== "23505") break;
    const raced = await existing();
    if (raced) return privateJson({ album: raced });
  }
  return privateJson({ error: "Couldn't create this student's folder." }, 500);
}
