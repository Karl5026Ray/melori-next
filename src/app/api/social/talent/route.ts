import { NextResponse } from "next/server";
import { requireAuth, isGuardFailure } from "@/lib/membership-server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { TALENT_DROP_SELECT as DROP_SELECT } from "@/lib/creativeRoles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/social/talent -> { members, latest, me }
//   members: everyone wearing a badge (newest-active first)
//   latest:  the newest live drop of each kind, for the hub preview
//   me:      the caller's own roles, so the hub knows whether to show "Claim"
export async function GET(req: Request) {
  const guard = await requireAuth(req);
  if (isGuardFailure(guard)) return guard;
  const supabase = getSupabaseAdmin();
  const now = new Date().toISOString();

  const [membersRes, dropsRes, meRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, username, display_name, avatar_url, creative_roles")
      .neq("creative_roles", "{}")
      .eq("status", "active")
      .order("last_seen_at", { ascending: false, nullsFirst: false })
      .limit(120),
    supabase
      .from("talent_drops")
      .select(DROP_SELECT)
      .gt("expires_at", now)
      .order("created_at", { ascending: false })
      .limit(30),
    supabase.from("profiles").select("creative_roles").eq("id", guard.membership.userId!).maybeSingle(),
  ]);

  if (membersRes.error) {
    console.error("talent hub members error:", membersRes.error);
    return NextResponse.json({ error: membersRes.error.message }, { status: 500 });
  }
  const latest: Record<string, unknown> = {};
  for (const d of dropsRes.data ?? []) {
    if (!latest[d.kind]) latest[d.kind] = d;
  }
  return NextResponse.json({
    members: membersRes.data ?? [],
    latest: ["song", "event", "video"].map((k) => latest[k]).filter(Boolean),
    me: { roles: meRes.data?.creative_roles ?? [] },
  });
}
