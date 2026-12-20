// TEMPORARY diagnostic (branch diag/vision-verify, never merged).
import { NextResponse } from "next/server";
import { moderateImage } from "@/lib/moderation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BASE = "https://ouvovhwizsuhjxxmccex.supabase.co/storage/v1/object/public/covers/";
const IMAGES = [
  BASE + "avatars/ab8c0fae-cd85-46b3-9b04-b230ce048571/1797723897939_daniel-r-sharp-avatar-1024.jpg",
  BASE + "artists/ab8c0fae-cd85-46b3-9b04-b230ce048571/cover_1797724982084_banner.png",
  BASE + "studio/ab8c0fae-cd85-46b3-9b04-b230ce048571/1797725197446_wasted-youth-cover-3000.jpg",
  "https://lh3.googleusercontent.com/a/ACg8ocLyqs1rGtO5nLW9OzfSguxV3wkujT5RoS-pW2I71EcTMxmuEIYp=s96-c",
];

export async function GET() {
  const out = await Promise.all(
    IMAGES.map(async (url) => {
      const t = Date.now();
      const r = await moderateImage(url);
      return { url: url.slice(-50), ms: Date.now() - t, decision: r.decision, reason: r.reason, degraded: r.degraded };
    }),
  );
  return NextResponse.json(out);
}
