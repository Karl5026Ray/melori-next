import { NextResponse } from "next/server";
import { ensureArtistRow } from "@/lib/artist";
import {
  generateTempPassword,
  isAdminGuardFailure,
  logAdminAction,
  requireAdmin,
} from "@/lib/admin-panel";
import { artistEmail, artistHandle } from "@/lib/managedAccounts";
import { isGuardFailure, requireAuth } from "@/lib/membership-server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { trimOrNull } from "@/lib/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/my-artists — the artist accounts the caller runs.
export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (isGuardFailure(auth)) return auth;
  const supabase = getSupabaseAdmin();

  const { data: links, error } = await supabase
    .from("managed_accounts")
    .select("member_id")
    .eq("manager_id", auth.membership.userId as string);
  if (error) {
    console.error("my-artists list failed:", error.message);
    return NextResponse.json({ error: "Could not load your artists." }, { status: 500 });
  }
  const ids = (links ?? []).map((l) => l.member_id as string);
  if (!ids.length) return NextResponse.json({ artists: [] });

  const [profiles, artists] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, username, display_name, avatar_url, bio, status")
      .in("id", ids)
      .order("display_name"),
    supabase.from("artists").select("profile_id, slug, is_published").in("profile_id", ids),
  ]);
  if (profiles.error || artists.error) {
    console.error("my-artists detail failed:", profiles.error?.message ?? artists.error?.message);
    return NextResponse.json({ error: "Could not load your artists." }, { status: 500 });
  }
  const pages = new Map((artists.data ?? []).map((a) => [a.profile_id as string, a]));

  return NextResponse.json({
    artists: (profiles.data ?? [])
      .filter((p) => p.status === "active")
      .map((p) => {
        const page = pages.get(p.id as string);
        return {
          id: p.id,
          name: p.display_name || p.username || "Artist",
          username: p.username,
          avatarUrl: p.avatar_url,
          hasBio: Boolean((p.bio as string | null)?.trim()),
          pageSlug: page?.slug ?? null,
          pageLive: Boolean(page?.is_published),
        };
      }),
  });
}

// POST /api/my-artists { name } — make a new artist account and link it.
// Admin only: this creates a member. The account gets a random password nobody
// sees; the manager opens it from this page, or uses Forgot password.
export async function POST(request: Request) {
  const admin = await requireAdmin(request);
  if (isAdminGuardFailure(admin)) return admin;

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const name = trimOrNull(body.name)?.slice(0, 60) ?? null;
  const handle = name ? artistHandle(name) : "";
  if (!name || handle.length < 2) {
    return NextResponse.json({ error: "Type the artist's name." }, { status: 400 });
  }
  const email = artistEmail(admin.email, handle);
  if (!email) {
    return NextResponse.json(
      { error: "New artists need your account to use a Gmail address." },
      { status: 400 },
    );
  }

  const supabase = getSupabaseAdmin();
  const { data: taken, error: takenError } = await supabase
    .from("profiles")
    .select("id")
    .eq("username", handle)
    .limit(1);
  if (takenError) {
    return NextResponse.json({ error: "Could not check that name. Try again." }, { status: 500 });
  }
  if (taken?.length) {
    return NextResponse.json({ error: `@${handle} is already a member.` }, { status: 409 });
  }

  const { data: created, error: createError } = await supabase.auth.admin.createUser({
    email,
    password: generateTempPassword(32),
    email_confirm: true,
    user_metadata: { display_name: name, username: handle },
  });
  if (createError || !created?.user) {
    const message = createError?.message ?? "";
    const exists = /already|registered|exists/i.test(message);
    console.error("my-artists create failed:", message);
    return NextResponse.json(
      { error: exists ? `${name} already has an account.` : "Could not create the account." },
      { status: exists ? 409 : 500 },
    );
  }
  const memberId = created.user.id;

  const { error: profileError } = await supabase.from("profiles").upsert(
    {
      id: memberId,
      role: "artist",
      status: "active",
      display_name: name,
      full_name: name,
      username: handle,
    },
    { onConflict: "id" },
  );
  const { error: linkError } = profileError
    ? { error: profileError }
    : await supabase
        .from("managed_accounts")
        .insert({ member_id: memberId, manager_id: admin.userId });
  if (profileError || linkError) {
    // Do not leave a half-made member behind that blocks the next try.
    console.error("my-artists setup failed:", (profileError ?? linkError)?.message);
    await supabase.auth.admin.deleteUser(memberId);
    return NextResponse.json({ error: "Could not create the account." }, { status: 500 });
  }
  await ensureArtistRow(memberId, { displayName: name, username: handle });
  await logAdminAction(admin, {
    action: "create",
    targetType: "artist",
    targetId: memberId,
    details: { via: "my-artists", username: handle },
  });
  return NextResponse.json({ ok: true, id: memberId, name });
}
