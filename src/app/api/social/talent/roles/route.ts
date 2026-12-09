import { NextResponse } from "next/server";
import { requireAuth, isGuardFailure } from "@/lib/membership-server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { normalizeRoles } from "@/lib/creativeRoles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// MM Talent badge for the signed-in member.
// Every member is already approved (Karl, 9 Dec 2026): picking roles is a
// label, not an application, so there is no review step here.

// GET /api/social/talent/roles -> { roles: string[] }
export async function GET(req: Request) {
  const guard = await requireAuth(req);
  if (isGuardFailure(guard)) return guard;
  const { data, error } = await getSupabaseAdmin()
    .from("profiles")
    .select("creative_roles")
    .eq("id", guard.membership.userId!)
    .maybeSingle();
  if (error) {
    console.error("talent roles GET error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ roles: normalizeRoles(data?.creative_roles) ?? [] });
}

// PUT /api/social/talent/roles  body { roles: string[] }  (empty array clears)
export async function PUT(req: Request) {
  const guard = await requireAuth(req);
  if (isGuardFailure(guard)) return guard;
  const body = await req.json().catch(() => ({}) as Record<string, unknown>);
  const roles = normalizeRoles((body as { roles?: unknown }).roles);
  if (roles === null) {
    return NextResponse.json({ error: "roles must be a list" }, { status: 400 });
  }
  const { error } = await getSupabaseAdmin()
    .from("profiles")
    .update({ creative_roles: roles })
    .eq("id", guard.membership.userId!);
  if (error) {
    console.error("talent roles PUT error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ roles });
}
