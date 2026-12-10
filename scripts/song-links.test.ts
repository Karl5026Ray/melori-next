// scripts/song-links.test.ts
//
// Karl, 10 Dec 2026: "a link system to copy song links for the MM Talent page"
// ... "needs to be easier, like when playing a song the share button is there."
// Pins: one link per song (/music/<id>), catalog songs forward to their album,
// the share button on both players, the Drop's song picker, Studio copy link,
// and that every link is one the Drop accepts.
//
// Run:  npx tsx scripts/song-links.test.ts
import fs from "node:fs";
import path from "node:path";
import { songPath, songShare, songUrl } from "../src/lib/songLinks";
import { meloriReleasePath } from "../src/lib/creativeRoles";

let pass = 0;
let fail = 0;
const check = (cond: unknown, label: string) => {
  if (cond) { pass++; console.log(`  ok    ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}`); }
};
const read = (p: string) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");

const UUID = "3f2a9c1e-8b7d-4e6f-9a01-23456789abcd";
check(songPath({ sourceType: "studio", id: UUID }) === `/music/${UUID}`, "studio song -> /music/<uuid>");
check(songPath({ sourceType: "legacy", id: 42 }) === "/music/42", "catalog song -> /music/<number>");
check(songPath({ id: 42 }) === "/music/42", "no sourceType means catalog (player default)");
check(songPath({ sourceType: "voice", id: "id_01", src: "/radio/voice/id_01.mp3" }) === null, "host clips get no link");
check(songPath({ sourceType: "studio", id: "not-a-uuid" }) === null, "a malformed studio id gets no link");
check(songUrl("/music/42") === "https://melorimusic.org/music/42", "links are full melorimusic.org URLs");
const sh = songShare({ sourceType: "legacy", id: 7, title: "Impossibly", artistName: "Kaiel R" });
check(sh?.url === "https://melorimusic.org/music/7" && sh.text.includes("Impossibly") && sh.text.includes("Kaiel R"), "share text names the song and artist");
check(meloriReleasePath(songUrl("/music/42")) === "/music/42", "the Drop accepts a catalog song link");
check(meloriReleasePath(songUrl(`/music/${UUID}`)) === `/music/${UUID}`, "the Drop accepts a studio song link");

const music = read("src/app/music/[id]/page.tsx");
check(/if \(\/\^\\d\+\$\/\.test\(params\.id\)\) \{\s*const album = await legacyAlbumPath\(params\.id\);\s*if \(album\) redirect\(album\);\s*notFound\(\);/.test(music), "/music/<number> forwards to the album, else 404");
check(/\.eq\("is_published", true\)\s*\.or\("moderation_status\.is\.null,moderation_status\.eq\.clean"\)/.test(music), "the forward keeps publish + moderation gates");

const bar = read("src/components/AudioPlayer.tsx");
check(/songShare\(current\)/.test(bar) && /<ShareButton/.test(bar), "desktop player bar has a share button for the song playing");
const radio = read("src/components/radio/RadioClient.tsx");
check(/const shareNow = display \? songShare\(display\) : null;/.test(radio) && /url=\{shareNow\.url\}/.test(radio), "phone/radio now-playing card has a share button");

const share = read("src/components/ShareButton.tsx");
check(/const openUp = r\.top > window\.innerHeight \/ 2;/.test(share), "share menu opens upward from a bottom bar");
check(/await copyText\(SHARE_URL\)/.test(share), "Copy link has the webview fallback");

const drop = read("src/app/social/talent/drop/page.tsx");
check(/\/api\/social\/talent\/my-songs/.test(drop) && /setF\(\(p\) => \(\{ \.\.\.p, title: s\.title, link: s\.url \}\)\)/.test(drop), "Drop: picking your song fills title and link");
check(/value=\{f\.link \?\? ""\}/.test(drop), "Drop: link field is controlled so a pick shows in it");

const api = read("src/app/api/social/talent/my-songs/route.ts");
check(/requireAuth\(req\)/.test(api), "my-songs requires sign-in");
check(/\.eq\("profile_id", uid\)/.test(api) && /\.eq\("moderation_status", "clean"\)/.test(api), "my-songs lists only your own clean, published songs");

const studio = read("src/app/studio/components/TrackList.tsx");
check(/track\.status === "published" && \(\s*<CopyLinkButton/.test(studio), "Studio: copy link on published songs");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
