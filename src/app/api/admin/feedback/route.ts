import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, isAdminGuardFailure } from "@/lib/admin-panel";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { FEEDBACK_STATUSES, type FeedbackStatus } from "@/lib/feedback";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// /api/admin/feedback — list feedback and mark it read/archived.
// Same gate as /api/admin/android-testers: requireAdmin() resolves the
// caller's Supabase bearer token and requires profiles.role === 'admin'.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (isAdminGuardFailure(admin)) return admin;

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("feedback")
    .select("id, created_at, name, email, comment, rating, platform, page, source, user_id, status")
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) {
    console.error("admin feedback list error:", error);
    return NextResponse.json({ error: "Could not load feedback." }, { status: 500 });
  }

  // Attach usernames for signed-in senders.
  const rows = data ?? [];
  const ids = [...new Set(rows.map((r) => r.user_id).filter(Boolean))] as string[];
  const names = new Map<string, string>();
  if (ids.length) {
    const { data: profiles } = await supabase.from("profiles").select("id, username").in("id", ids);
    for (const p of profiles ?? []) if (p.username) names.set(p.id, p.username);
  }
  return NextResponse.json({
    items: rows.map((r) => ({ ...r, username: r.user_id ? names.get(r.user_id) ?? null : null })),
  });
}

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (isAdminGuardFailure(admin)) return admin;

  const body = await req.json().catch(() => ({}));
  const ids: string[] = Array.isArray(body?.ids)
    ? [...new Set((body.ids as unknown[]).map(String).filter((s) => UUID_RE.test(s)))].slice(0, 500)
    : [];
  const status = body?.status as FeedbackStatus;
  if (!ids.length || !FEEDBACK_STATUSES.includes(status)) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const { error } = await getSupabaseAdmin().from("feedback").update({ status }).in("id", ids);
  if (error) {
    console.error("admin feedback update error:", error);
    return NextResponse.json({ error: "Could not update." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
