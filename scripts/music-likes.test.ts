/* eslint-disable no-console */
// scripts/music-likes.test.ts
//
// Pins ♪ likes (Karl, 8 Dec 2026): "a space to show if you like a song or
// album... a music symbol, with a number next to it for likes", a "Most liked
// this week" row on /music, and every member with published music getting a
// linked artist page (migrations 110 and 111).
//
// Run:  npx tsx scripts/music-likes.test.ts

import fs from "node:fs";
import path from "node:path";
import {
  formatLikeCount,
  likeKey,
  parseLikeKey,
  parseLikeKeyList,
  pickRanked,
  MAX_LIKE_KEYS,
} from "@/lib/musicLikes";

let checks = 0;
let failures = 0;
function expect(label: string, actual: unknown, wanted: unknown) {
  checks += 1;
  const a = JSON.stringify(actual);
  const w = JSON.stringify(wanted);
  if (a === w) console.log(`  ok    ${label}`);
  else {
    failures += 1;
    console.log(`  FAIL  ${label} — got ${a}, wanted ${w}`);
  }
}
const root = path.resolve(__dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
const U = "0f8fad5b-d9cb-469f-a165-70867728950e";

console.log("keys");
expect("release key", parseLikeKey("release:12"), { kind: "release", id: "12" });
expect("album key", parseLikeKey(`studio_album:${U}`), { kind: "studio_album", id: U });
expect("track key lowercased", parseLikeKey(`studio_track:${U.toUpperCase()}`)?.id, U);
expect("unknown kind rejected", parseLikeKey("video:12"), null);
expect("release needs an integer", parseLikeKey("release:abc"), null);
expect("release 0 rejected", parseLikeKey("release:0"), null);
expect("track needs a uuid", parseLikeKey("studio_track:12"), null);
expect("no colon rejected", parseLikeKey("release12"), null);
expect("non-string rejected", parseLikeKey(12), null);
expect("likeKey matches CatalogItem.key format", likeKey("studio_track", U), `studio_track:${U}`);
expect("list dedupes + drops junk", parseLikeKeyList(`release:1, release:1,bad,studio_album:${U}`), ["release:1", `studio_album:${U}`]);
expect("list capped", parseLikeKeyList(Array.from({ length: 300 }, (_, i) => `release:${i + 1}`).join(",")).length, MAX_LIKE_KEYS);
expect("empty list", parseLikeKeyList(null), []);

console.log("count display");
expect("0 shows nothing", formatLikeCount(0), null);
expect("negative shows nothing", formatLikeCount(-3), null);
expect("undefined shows nothing", formatLikeCount(undefined), null);
expect("1", formatLikeCount(1), "1");
expect("999", formatLikeCount(999), "999");
expect("1000 -> 1K", formatLikeCount(1000), "1K");
expect("1250 -> 1.2K", formatLikeCount(1250), "1.2K");
expect("12500 -> 12K", formatLikeCount(12500), "12K");
expect("1.5M", formatLikeCount(1_500_000), "1.5M");

console.log("most liked row");
const items = [{ key: "release:1" }, { key: "release:2" }, { key: "release:3" }];
expect("ranked order kept", pickRanked(items, ["release:3", "release:1"], 8).map((i) => i.key), ["release:3", "release:1"]);
expect("keys without a card skipped", pickRanked(items, [`studio_track:${U}`, "release:2"], 8).map((i) => i.key), ["release:2"]);
expect("limit respected", pickRanked(items, ["release:1", "release:2", "release:3"], 2).length, 2);

console.log("wiring");
const card = read("src/components/CatalogCard.tsx");
expect("CatalogCard renders the like button", /<MusicLikeButton\s+itemKey=\{item\.key\}/.test(card), true);
const button = read("src/components/MusicLikeButton.tsx");
expect("button uses brand orange when liked", button.includes("text-brand-primary"), true);
expect("button hides a zero count via formatLikeCount", button.includes("formatLikeCount(state.count)"), true);
expect("signed-out tap goes to sign in with next=", button.includes("/social/auth?next="), true);
expect("album page has the button", read("src/app/music/album/[slug]/page.tsx").includes("itemKey={`studio_album:${album.id}`}"), true);
expect("release page has the button", read("src/app/albums/[slug]/page.tsx").includes("itemKey={`release:${release.id}`}"), true);
expect("song page has the button", read("src/app/music/[id]/page.tsx").includes("itemKey={`studio_track:${track.id}`}"), true);
const musicPage = read("src/app/music/page.tsx");
expect("/music asks for the week's top likes", musicPage.includes("getTopLikedKeys(7"), true);
expect("/music passes topLiked down", musicPage.includes("topLiked={topLiked}"), true);
expect("/music keeps ISR (issue #280)", /export const revalidate = 60;/.test(musicPage) && !/export const dynamic/.test(musicPage), true);
const client = read("src/components/MusicPageClient.tsx");
expect("row titled Most liked this week", client.includes("Most liked this week"), true);
expect("row hidden while searching", client.includes("!query.trim()"), true);
expect("artist page shows the total", read("src/app/artists/[slug]/page.tsx").includes('data-testid="artist-like-total"'), true);
const likesClient = read("src/lib/musicLikesClient.ts");
expect("a counts load started before a tap cannot overwrite it", likesClient.includes("tapped meanwhile"), true);
const route = read("src/app/api/music/likes/route.ts");
expect("POST requires sign-in", route.includes("requireAuth(req)"), true);
expect("POST checks the item is public", route.includes("isLikeableItem(target)"), true);

console.log("migrations");
const m111 = read("supabase/migrations/111_music_likes.sql");
expect("one like per member per item", m111.includes("unique (profile_id, item_kind, item_id)"), true);
expect("RLS on", m111.includes("enable row level security"), true);
expect("no client policies on music_likes", /create policy/i.test(m111), false);
expect("clients locked out", m111.includes("revoke all on public.music_likes from anon, authenticated"), true);
const m110 = read("supabase/migrations/110_auto_artist_page_for_studio_music.sql");
expect("110 trigger on studio_tracks", m110.includes("after insert or update of status, moderation_status, profile_id on public.studio_tracks"), true);
expect("110 backfills unpublished pages", m110.includes("set is_published = true"), true);

console.log(`\n${checks - failures}/${checks} checks passed`);
if (failures > 0) process.exit(1);
