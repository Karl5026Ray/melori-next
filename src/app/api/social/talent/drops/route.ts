import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAuth, isGuardFailure } from "@/lib/membership-server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { moderateText, moderateTextAndImage } from "@/lib/moderation";
import { parseYouTubeUrl } from "@/lib/youtube";
import {
  canDrop,
  cleanText,
  DROP_KINDS,
  isOwnFlyerPath,
  meloriReleasePath,
  validEventDate,
  type DropKind,
  TALENT_DROP_SELECT as DROP_SELECT,
} from "@/lib/creativeRoles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";


// GET /api/social/talent/drops?kind=song|event|video&limit=30
export async function GET(req: Request) {
  const guard = await requireAuth(req);
  if (isGuardFailure(guard)) return guard;
  const url = new URL(req.url);
  const kind = url.searchParams.get("kind");
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 30, 1), 60);
  let q = getSupabaseAdmin()
    .from("talent_drops")
    .select(DROP_SELECT)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(limit);
  if (kind && (DROP_KINDS as string[]).includes(kind)) q = q.eq("kind", kind);
  const { data, error } = await q;
  if (error) {
    console.error("talent drops GET error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ drops: data ?? [] });
}

const held = () =>
  NextResponse.json(
    { error: "This post couldn't go up. Check the words and picture and try again." },
    { status: 422 },
  );

// POST /api/social/talent/drops
//   song : { kind, title, link, body? }            link = a release on Melori
//   event: { kind, title, flyer_path, event_date, event_time?, venue?, city?, body? }
//   video: { kind, title?, youtube, body? }       also lands in Melori Mirror
export async function POST(req: Request) {
  const guard = await requireAuth(req);
  if (isGuardFailure(guard)) return guard;
  const userId = guard.membership.userId!;
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const kind = b.kind as DropKind;
  if (!DROP_KINDS.includes(kind)) {
    return NextResponse.json({ error: "Pick a song, event or video" }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const { data: profile } = await supabase
    .from("profiles")
    .select("creative_roles")
    .eq("id", userId)
    .maybeSingle();
  if (!canDrop(profile?.creative_roles)) {
    return NextResponse.json({ error: "Pick your MM Talent badge first" }, { status: 403 });
  }

  const title = cleanText(b.title, 120);
  const body = cleanText(b.body, 500);
  const row: Record<string, unknown> = { author_id: userId, kind, title, body };

  if (kind === "song") {
    const link = meloriReleasePath(b.link);
    if (!link) {
      return NextResponse.json(
        { error: "Paste the link to your song or album on Melori" },
        { status: 400 },
      );
    }
    if (!title) return NextResponse.json({ error: "Add the song title" }, { status: 400 });
    row.link_url = link;
    const mod = await moderateText([title, body].filter(Boolean).join("\n"));
    if (mod.decision === "quarantine" || mod.decision === "review") return held();
  }

  if (kind === "event") {
    const date = validEventDate(b.event_date);
    if (!date) return NextResponse.json({ error: "Add the event date (today or later)" }, { status: 400 });
    if (!isOwnFlyerPath(b.flyer_path, userId)) {
      return NextResponse.json({ error: "Upload the flyer first" }, { status: 400 });
    }
    if (!title) return NextResponse.json({ error: "Add the event name" }, { status: 400 });
    // Built here from the validated path, never taken from the client.
    const flyerUrl = supabase.storage.from("covers").getPublicUrl(b.flyer_path).data.publicUrl;
    row.flyer_url = flyerUrl;
    row.event_date = date;
    row.event_time = cleanText(b.event_time, 40);
    row.venue = cleanText(b.venue, 120);
    row.city = cleanText(b.city, 80);
    const text = [title, body, row.venue, row.city].filter(Boolean).join("\n");
    const mod = await moderateTextAndImage(text, flyerUrl);
    if (mod.decision === "quarantine" || mod.decision === "review") return held();
  }

  if (kind === "video") {
    const video = parseYouTubeUrl(b.youtube);
    if (!video) return NextResponse.json({ error: "Paste a YouTube video link" }, { status: 400 });
    row.youtube_id = video.id;
    row.link_url = video.url;
    row.title = title || "New video";
    const mod = await moderateText([row.title, body].filter(Boolean).join("\n"));
    if (mod.decision === "quarantine" || mod.decision === "review") return held();

    // The same video also shows in Melori Mirror, so a drop never splits traffic
    // into a second feed. Expiry is left to the social_videos trigger (3 weeks).
    const { data: sv, error: svErr } = await supabase
      .from("social_videos")
      .insert({
        user_id: userId,
        title: row.title,
        description: body,
        video_url: video.url,
        thumbnail_url: video.thumbnailUrl,
        media_type: "video",
        source: "youtube",
        youtube_id: video.id,
        youtube_url: video.url,
      })
      .select("id")
      .single();
    if (svErr) console.error("talent video -> Mirror insert error:", svErr);
    else row.social_video_id = sv.id;
  }

  const { data, error } = await supabase.from("talent_drops").insert(row).select(DROP_SELECT).single();
  if (error) {
    console.error("talent drop insert error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  revalidatePath("/social/talent");
  if (kind === "video") revalidatePath("/social/mirror");
  return NextResponse.json({ drop: data }, { status: 201 });
}

// DELETE /api/social/talent/drops?id=<uuid>  (your own drop)
export async function DELETE(req: Request) {
  const guard = await requireAuth(req);
  if (isGuardFailure(guard)) return guard;
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
  const { error } = await getSupabaseAdmin()
    .from("talent_drops")
    .delete()
    .eq("id", id)
    .eq("author_id", guard.membership.userId!);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
