import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getRequestMembership } from "@/lib/membership-server";
import { syncArtistAvatarFromProfile } from "@/lib/sync-artist-avatar";
import { moderateText, moderateImage } from "@/lib/moderation";
import { recordModeration } from "@/lib/moderation-record";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// PATCH /api/social/profile — Update the signed-in user's own profile row.
// The caller is identified from the Supabase access token (Authorization: Bearer …),
// never from the body — so users can only edit themselves.
export async function PATCH(req: NextRequest) {
  const { userId } = await getRequestMembership(req);
  if (!userId) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const update: Record<string, any> = {};
  if (typeof body.display_name === "string") {
    const v = body.display_name.trim();
    if (!v) {
      return NextResponse.json(
        { error: "display_name cannot be empty" },
        { status: 400 },
      );
    }
    if (v.length > 50) {
      return NextResponse.json(
        { error: "display_name must be 50 characters or fewer" },
        { status: 400 },
      );
    }
    update.display_name = v;
  }
  if (typeof body.username === "string") {
    const v = body.username.trim().toLowerCase();
    if (v && !/^[a-z0-9_.]{3,30}$/.test(v)) {
      return NextResponse.json(
        {
          error:
            "username must be 3-30 chars, lowercase letters, numbers, underscore or dot",
        },
        { status: 400 },
      );
    }
    if (v) update.username = v;
  }
  if ("bio" in body) {
    const raw = body.bio;
    if (raw !== null && typeof raw !== "string") {
      return NextResponse.json({ error: "Invalid bio" }, { status: 400 });
    }
    if (typeof raw === "string" && raw.length > 500) {
      return NextResponse.json(
        { error: "bio must be 500 characters or fewer" },
        { status: 400 },
      );
    }
    update.bio = raw ?? null;
  }
  if ("birth_date" in body) {
    const raw = body.birth_date;
    if (raw === null || raw === "") {
      update.birth_date = null;
    } else if (
      typeof raw !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(raw) ||
      Number.isNaN(new Date(raw + "T00:00:00Z").getTime())
    ) {
      return NextResponse.json(
        { error: "birth_date must be an ISO date (YYYY-MM-DD)" },
        { status: 400 },
      );
    } else {
      const d = new Date(raw + "T00:00:00Z");
      const now = new Date();
      if (d.getTime() > now.getTime()) {
        return NextResponse.json(
          { error: "birth_date can't be in the future" },
          { status: 400 },
        );
      }
      update.birth_date = raw;
    }
  }
  if ("birthday_visible" in body) {
    if (typeof body.birthday_visible !== "boolean") {
      return NextResponse.json(
        { error: "birthday_visible must be a boolean" },
        { status: 400 },
      );
    }
    update.birthday_visible = body.birthday_visible;
  }
  if ("city" in body) {
    const raw = body.city;
    if (raw === null || raw === "") {
      update.city = null;
    } else if (typeof raw !== "string" || raw.length > 120) {
      return NextResponse.json(
        { error: "city must be 120 characters or fewer" },
        { status: 400 },
      );
    } else {
      update.city = raw.trim();
    }
  }
  if ("avatar_url" in body) {
    const raw = body.avatar_url;
    if (raw === null || raw === "") {
      update.avatar_url = null;
    } else if (typeof raw !== "string") {
      return NextResponse.json(
        { error: "Invalid avatar_url" },
        { status: 400 },
      );
    } else {
      // Bound length and require an http(s) URL. This is user-visible content
      // rendered as an <img> across the app; we don't want a caller storing
      // javascript:/data:/file: URLs or a 10kB blob URL that breaks pages.
      const trimmed = raw.trim();
      if (trimmed.length > 2048) {
        return NextResponse.json(
          { error: "avatar_url too long" },
          { status: 400 },
        );
      }
      if (!/^https?:\/\//i.test(trimmed) || trimmed.includes("..")) {
        return NextResponse.json(
          { error: "avatar_url must be an http(s) URL" },
          { status: 400 },
        );
      }
      update.avatar_url = trimmed;
    }
  }
  if ("social_links" in body) {
    // Up to 5 clickable links per profile. Each is { label, url }. We bound the
    // count and lengths, and require http(s) URLs so a caller can't store a
    // javascript:/data: URL that renders as a clickable <a>. The column has a
    // matching max-5 CHECK constraint (migration 039) as a backstop.
    const raw = body.social_links;
    if (raw === null) {
      update.social_links = [];
    } else if (!Array.isArray(raw)) {
      return NextResponse.json(
        { error: "social_links must be an array" },
        { status: 400 },
      );
    } else {
      if (raw.length > 5) {
        return NextResponse.json(
          { error: "You can add up to 5 links" },
          { status: 400 },
        );
      }
      const cleaned: { label: string; url: string }[] = [];
      for (const item of raw) {
        if (!item || typeof item !== "object") continue;
        const label = typeof item.label === "string" ? item.label.trim().slice(0, 60) : "";
        const url = typeof item.url === "string" ? item.url.trim().slice(0, 2048) : "";
        if (!url) continue; // skip empty rows
        if (!/^https?:\/\//i.test(url) || url.includes("..")) {
          return NextResponse.json(
            { error: "Each link must be a valid http(s) URL" },
            { status: 400 },
          );
        }
        cleaned.push({ label: label || url, url });
      }
      update.social_links = cleaned;
    }
  }
  if ("page_radio" in body) {
    // Radio on my page (migration 116): visitors hear this member's songs
    // after their first tap.
    if (typeof body.page_radio !== "boolean") {
      return NextResponse.json(
        { error: "page_radio must be true or false" },
        { status: 400 },
      );
    }
    update.page_radio = body.page_radio;
  }
  if ("notifications_email" in body) {
    if (typeof body.notifications_email !== "boolean") {
      return NextResponse.json(
        { error: "notifications_email must be a boolean" },
        { status: 400 },
      );
    }
    update.notifications_email = body.notifications_email;
  }

  if (Object.keys(update).length === 0) {
    return NextResponse.json(
      { error: "No fields to update" },
      { status: 400 },
    );
  }

  // --- Content moderation on profile fields ------------------------------
  // Bio + display_name are text-screened; avatar/banner images are screened.
  // Pornographic content is refused; borderline is allowed but flagged.
  const bioText = typeof update.bio === "string" ? update.bio : "";
  const nameText = typeof update.display_name === "string" ? update.display_name : "";
  const profileText = [nameText, bioText].filter(Boolean).join("\n").trim();
  if (profileText) {
    const mod = await moderateText(profileText);
    if (mod.decision === "quarantine") {
      await recordModeration({ contentType: "bio", contentId: userId, authorId: userId, result: mod, excerpt: profileText });
      return NextResponse.json(
        { error: "This profile text can't be saved. It appears to contain explicit sexual content, which isn't permitted." },
        { status: 422 },
      );
    }
    if (mod.decision === "flag") {
      update.bio_moderation_status = "flagged";
      update.bio_moderation_reason = mod.reason;
      await recordModeration({ contentType: "bio", contentId: userId, authorId: userId, result: mod, excerpt: profileText });
    } else if ("bio" in update) {
      update.bio_moderation_status = "clean";
      update.bio_moderation_reason = null;
    }
  }
  // Only screen images that are actually changing. The edit-profile forms send
  // the current avatar_url on every save, so re-screening it would make a bio
  // or name edit depend on the vision model (and pay for it) for no reason.
  const imageFields = (["avatar_url", "banner_url"] as const).filter(
    (f) => typeof update[f] === "string" && update[f],
  );
  let savedImages: Partial<Record<"avatar_url" | "banner_url", string | null>> = {};
  if (imageFields.length) {
    const { data: current } = await getSupabaseAdmin()
      .from("profiles")
      .select("avatar_url, banner_url")
      .eq("id", userId)
      .maybeSingle();
    savedImages = current ?? {};
  }
  for (const field of imageFields) {
    const url = update[field] as string;
    if (url === savedImages[field]) continue; // already on the profile
    const mod = await moderateImage(url);
    if (mod.decision === "quarantine") {
      await recordModeration({ contentType: field === "avatar_url" ? "avatar" : "banner", authorId: userId, result: mod, mediaUrl: url });
      return NextResponse.json(
        { error: `This ${field === "avatar_url" ? "profile photo" : "banner"} can't be saved. It appears to contain explicit sexual content, which isn't permitted.` },
        { status: 422 },
      );
    }
    if (mod.decision === "review") {
      // Screening failed (model outage). Avatars and banners have no held
      // state, so don't save an unchecked image; ask the user to retry.
      return NextResponse.json(
        { error: `We couldn't check your ${field === "avatar_url" ? "profile photo" : "banner"} just now. Please try again in a moment.` },
        { status: 503 },
      );
    }
    if (mod.decision === "flag") {
      await recordModeration({ contentType: field === "avatar_url" ? "avatar" : "banner", authorId: userId, result: mod, mediaUrl: url });
    }
  }

  const supabase = getSupabaseAdmin();

  // If the user is changing username, make sure it isn't already taken.
  if (update.username) {
    const { data: taken } = await supabase
      .from("profiles")
      .select("id")
      .eq("username", update.username)
      .neq("id", userId)
      .maybeSingle();
    if (taken) {
      return NextResponse.json(
        { error: "That username is already taken" },
        { status: 409 },
      );
    }
  }

  const attemptUpdate = async (payload: Record<string, any>) =>
    supabase
      .from("profiles")
      .update(payload)
      .eq("id", userId)
      .select("*")
      .single();

  let { data, error } = await attemptUpdate(update);

  // If notifications_email column doesn't exist yet, retry without it so the
  // rest of the update still lands. Client treats this as a soft-success.
  if (
    error &&
    "notifications_email" in update &&
    /notifications_email/.test(error.message ?? "")
  ) {
    const { notifications_email: _skip, ...rest } = update;
    if (Object.keys(rest).length > 0) {
      ({ data, error } = await attemptUpdate(rest));
    } else {
      // Nothing else to update — return current row.
      const { data: current } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .maybeSingle();
      return NextResponse.json({
        profile: current,
        warning: "notifications_email column missing — preference not persisted",
      });
    }
  }

  if (error) {
    console.error("Profile update failed:", error);
    return NextResponse.json(
      { error: error.message ?? "Failed to update profile" },
      { status: 500 },
    );
  }

  // Keep a linked artist row's avatar in sync with the profile photo.
  if ("avatar_url" in update) {
    await syncArtistAvatarFromProfile(userId, update.avatar_url as string | null);
  }

  return NextResponse.json({ profile: data });
}
