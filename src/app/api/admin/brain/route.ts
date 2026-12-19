import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, isAdminGuardFailure } from "@/lib/admin-panel";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { validateManualFact } from "@/lib/brain";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// /api/admin/brain — Karl's review list for Melori Brain.
// Same gate as /api/admin/feedback: requireAdmin() resolves the caller's
// Supabase bearer token and requires profiles.role === 'admin'.
//
// GET   facts waiting for him (pending, stale), the latest verified manual
//       facts, open questions nobody could answer, and catalog counts.
// POST  { action: "verify" | "hide" | "retire", ids }       facts
//       { action: "add", fact }                              new manual fact (verified: he typed it)
//       { action: "edit", id, fact }                         rewrite a manual fact, re-verified
//       { action: "question", ids, status: "done"|"ignored" } close questions
//       { action: "sync" }                                   run the catalog sync now

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const cleanIds = (v: unknown): string[] =>
  Array.isArray(v) ? [...new Set(v.map(String).filter((s) => UUID_RE.test(s)))].slice(0, 200) : [];

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (isAdminGuardFailure(admin)) return admin;
  const supabase = getSupabaseAdmin();

  const cols = "id, kind, title, subject, body, url, source_label, origin, status, last_checked_at, updated_at";
  const [review, manual, questions, counts] = await Promise.all([
    supabase.from("brain_facts").select(cols).in("status", ["pending", "stale"]).order("updated_at", { ascending: false }).limit(200),
    supabase.from("brain_facts").select(cols).eq("origin", "manual").eq("status", "verified").order("updated_at", { ascending: false }).limit(200),
    supabase
      .from("brain_questions")
      .select("id, question, ask_count, answered, last_asked_at")
      .eq("status", "new")
      .eq("answered", false)
      .order("ask_count", { ascending: false })
      .order("last_asked_at", { ascending: false })
      .limit(100),
    supabase.from("brain_facts").select("kind, status, origin").eq("status", "verified").limit(5000),
  ]);
  const err = review.error ?? manual.error ?? questions.error ?? counts.error;
  if (err) {
    console.error("admin brain load error:", err);
    return NextResponse.json({ error: "Could not load Melori Brain." }, { status: 500 });
  }
  const byKind: Record<string, number> = {};
  for (const r of counts.data ?? []) byKind[r.kind] = (byKind[r.kind] ?? 0) + 1;

  return NextResponse.json({
    review: review.data ?? [],
    manual: manual.data ?? [],
    questions: questions.data ?? [],
    verifiedByKind: byKind,
  });
}

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (isAdminGuardFailure(admin)) return admin;
  const supabase = getSupabaseAdmin();
  const body = await req.json().catch(() => ({}));
  const action = body?.action;
  const now = new Date().toISOString();

  if (action === "verify" || action === "hide" || action === "retire") {
    const ids = cleanIds(body.ids);
    if (!ids.length) return NextResponse.json({ error: "Bad request" }, { status: 400 });
    const status = action === "verify" ? "verified" : action === "hide" ? "hidden" : "retired";
    const patch: Record<string, unknown> = { status, updated_at: now };
    if (action === "verify") patch.last_checked_at = now;
    // Retire is for Karl's own facts; synced facts are hidden instead, so the
    // nightly sync doesn't bring them back.
    let qb = supabase.from("brain_facts").update(patch).in("id", ids);
    if (action === "retire") qb = qb.eq("origin", "manual");
    const { error } = await qb;
    if (error) {
      console.error("admin brain update error:", error);
      return NextResponse.json({ error: "Could not update." }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  if (action === "add" || action === "edit") {
    const parsed = validateManualFact(body.fact);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const row = { ...parsed.value, origin: "manual", status: "verified", last_checked_at: now, updated_at: now };
    if (action === "add") {
      const { data, error } = await supabase.from("brain_facts").insert(row).select("id").single();
      if (error) {
        console.error("admin brain add error:", error);
        return NextResponse.json({ error: "Could not save that fact." }, { status: 500 });
      }
      return NextResponse.json({ ok: true, id: data.id });
    }
    const id = String(body.id ?? "");
    if (!UUID_RE.test(id)) return NextResponse.json({ error: "Bad request" }, { status: 400 });
    const { error } = await supabase.from("brain_facts").update(row).eq("id", id).eq("origin", "manual");
    if (error) {
      console.error("admin brain edit error:", error);
      return NextResponse.json({ error: "Could not save that fact." }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  if (action === "question") {
    const ids = cleanIds(body.ids);
    const status = body.status === "done" || body.status === "ignored" ? body.status : null;
    if (!ids.length || !status) return NextResponse.json({ error: "Bad request" }, { status: 400 });
    const { error } = await supabase.from("brain_questions").update({ status }).in("id", ids);
    if (error) {
      console.error("admin brain question error:", error);
      return NextResponse.json({ error: "Could not update." }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  if (action === "sync") {
    const { data, error } = await supabase.rpc("brain_sync_catalog");
    if (error) {
      console.error("brain_sync_catalog failed:", error);
      return NextResponse.json({ error: "Sync failed." }, { status: 500 });
    }
    return NextResponse.json({ ok: true, result: data });
  }

  return NextResponse.json({ error: "Bad request" }, { status: 400 });
}
