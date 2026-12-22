import { NextResponse } from "next/server";
import { logAdminAction } from "@/lib/admin-panel";
import { isGuardFailure, requireAuth } from "@/lib/membership-server";
import { rateLimit } from "@/lib/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const refuse = () =>
  NextResponse.json({ error: "You don't manage that account." }, { status: 403 });

// POST /api/my-artists/switch { memberId }
//
// Returns a one-time token that signs THIS browser in as an artist the caller
// manages. It is as good as a password, so every condition is checked here,
// against the database, on every call:
//   * the caller is signed in, and their account is active
//   * a managed_accounts row links caller -> artist
//   * the artist account is active and is never an admin
// The token is single-use, is never logged, and no email is sent.
export async function POST(request: Request) {
  const auth = await requireAuth(request);
  if (isGuardFailure(auth)) return auth;
  const managerId = auth.membership.userId as string;

  const limit = rateLimit(`my-artists:switch:${managerId}`, 10, 0.2);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Slow down a second, then try again." }, { status: 429 });
  }

  const body = (await request.json().catch(() => ({}))) as { memberId?: unknown };
  const memberId = typeof body.memberId === "string" ? body.memberId : "";
  if (!UUID.test(memberId)) return refuse();

  const supabase = getSupabaseAdmin();
  const { data: link, error: linkError } = await supabase
    .from("managed_accounts")
    .select("member_id")
    .eq("manager_id", managerId)
    .eq("member_id", memberId)
    .maybeSingle();
  if (linkError || !link) return refuse();

  const { data: people, error: peopleError } = await supabase
    .from("profiles")
    .select("id, role, status")
    .in("id", [managerId, memberId]);
  const manager = people?.find((p) => p.id === managerId);
  const member = people?.find((p) => p.id === memberId);
  if (peopleError || manager?.status !== "active" || member?.status !== "active") return refuse();
  if (member.role === "admin") return refuse();

  const { data: account } = await supabase.auth.admin.getUserById(memberId);
  const email = account?.user?.email;
  if (!email) {
    return NextResponse.json({ error: "That account has no sign-in email." }, { status: 409 });
  }
  const { data: generated, error: tokenError } = await supabase.auth.admin.generateLink({
    type: "magiclink",
    email,
  });
  const tokenHash = generated?.properties?.hashed_token;
  if (tokenError || !tokenHash || generated?.user?.id !== memberId) {
    console.error("my-artists switch failed:", tokenError?.message ?? "token/user mismatch");
    return NextResponse.json({ error: "Could not open that account. Try again." }, { status: 500 });
  }

  await logAdminAction(
    { userId: managerId, email: auth.membership.email },
    { action: "switch", targetType: "artist", targetId: memberId },
  );
  return NextResponse.json({ tokenHash }, { headers: { "Cache-Control": "no-store" } });
}
