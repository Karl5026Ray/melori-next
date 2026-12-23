/* eslint-disable no-console */
// scripts/school-photos.test.ts — private school photos and family codes.
// Run:  npx tsx scripts/school-photos.test.ts
import fs from "node:fs";
import path from "node:path";

process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-secret-for-unit-test-only";
import { albumToken, displayCode, isAlbumOpen, isTokenValid, newCode, normalizeCode, SCHOOL_BUCKET, tokenAlbumId } from "@/lib/schoolPhotos";
import { groupByStudent } from "@/app/studio/school-photos/sortedFolder";
import { generateWatermarkedImages } from "@/lib/gallery-watermark";
import sharp from "sharp";
import { assign, uploadName, type Shot } from "@/app/studio/school-photos/live/plan";

let checks = 0;
let failures = 0;
const check = (label: string, ok: boolean) => {
  checks += 1;
  if (!ok) failures += 1;
  console.log(`  ${ok ? "ok   " : "FAIL "} ${label}`);
};
const read = (f: string) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const code = newCode();
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
check("codes are 10 easy-to-read characters", /^[A-HJ-NP-Z2-9]{10}$/.test(code));
check("codes differ", new Set(Array.from({ length: 500 }, newCode)).size === 500);
check("typed codes survive case, dashes and spaces", normalizeCode(` ${displayCode(code).toLowerCase()} `) === code);
check("bad codes are refused", [null, "", "ABC", "O0I1O0I1OI", "x".repeat(99), code + "A"].every((c) => normalizeCode(c) === null));

const now = Date.now();
const token = albumToken(A, code, now);
check("a token opens its own album", isTokenValid(token, A, code, now) && tokenAlbumId(token) === A);
check("a token never opens another child's album", !isTokenValid(token, B, code, now) && !isTokenValid(token.replace(A, B), B, code, now));
check("a new code ends old visits", !isTokenValid(token, A, newCode(), now));
check("a token runs out after 12 hours", !isTokenValid(token, A, code, now + 13 * 3_600_000));
check("a stretched expiry is refused", !isTokenValid(token.replace(/\.(\d+)\./, (_, n) => `.${Number(n) + 9999}.`), A, code, now));
check("junk tokens are refused", [undefined, "", "a.b.c", `${token}.x`].every((t) => !isTokenValid(t, A, code, now)));
const later = new Date(now + 1000).toISOString();
check("off or expired albums stay shut", isAlbumOpen({ is_active: true, expires_at: later }) && !isAlbumOpen({ is_active: false, expires_at: later }) && !isAlbumOpen({ is_active: true, expires_at: new Date(now - 1).toISOString() }));

const f = (p: string) => ({ name: p.split("/").pop()!, webkitRelativePath: p }) as File & { webkitRelativePath: string };
const log = `\ufeffLast name,First name,Grade,Teacher,OK to post,Original image,Sorted file\r\n"O'Neil, Jr",Ben,3,Ms. Lee,NO,IMG_3.JPG,"Grade-3-Ms.-Lee/O'Neil,-Jr_Ben/O'Neil,-Jr_Ben_01.jpg"`;
const groups = groupByStudent([f("Sorted-X/Grade-3-Ms.-Lee/O'Neil,-Jr_Ben/O'Neil,-Jr_Ben_01.jpg"), f("Sorted-X/Grade-3-Ms.-Lee/Stone_Ava/Stone_Ava_01.jpg"), f("Sorted-X/Grade-3-Ms.-Lee/Stone_Ava/Stone_Ava_01.cr3"), f("Sorted-X/Image-Log.csv"), f("Sorted-X/loose.jpg")], log);
check("sorted folders become one album per child, with names from the log", groups.length === 2 && groups[0].student === "Ben O'Neil, Jr" && groups[0].teacher === "Ms. Lee" && groups[1].student === "Ava Stone" && groups[1].files.length === 1);

const shot = (path: string, sec: number, card: string | null = null): Shot => ({ path, taken: `2026:12:23 09:00:${String(sec).padStart(2, "0")}.000`, modified: 0, card });
const day = [shot("IMG_9998.JPG", 1), shot("IMG_9999.JPG", 2, "AVA"), shot("IMG_0001.JPG", 3), shot("IMG_0003.JPG", 5), shot("IMG_0004.JPG", 6, "?"), shot("IMG_0005.JPG", 7)];
let plan = assign(day, {});
check("a card starts a child, across the 9999 rollover", plan.get("IMG_0001.JPG") === "AVA" && plan.get("IMG_0003.JPG") === "AVA");
check("photos before any card, or after an unknown card, belong to nobody", plan.get("IMG_9998.JPG") === null && plan.get("IMG_0005.JPG") === null);
plan = assign([...day, shot("IMG_0002.JPG", 4, "BEN")], {});
check("a card that arrives late still wins", plan.get("IMG_0001.JPG") === "AVA" && plan.get("IMG_0003.JPG") === "BEN");
plan = assign(day, { "IMG_0003.JPG": "CARA" });
check("a fix by hand holds until the next card", plan.get("IMG_0001.JPG") === "AVA" && plan.get("IMG_0003.JPG") === "CARA" && plan.get("IMG_0005.JPG") === null);

check("upload names carry the capture time", uploadName(shot("2026/IMG_0001.JPG", 3)) === "090003000-IMG_0001.JPG" && uploadName({ ...shot("a/IMG_1.JPG", 3), taken: "" }) === "a-IMG_1.JPG");

const sql = read("supabase/migrations/122_school_photos.sql");
check("both tables are closed to the public", (sql.match(/enable row level security/g) ?? []).length === 2 && (sql.match(/from anon, authenticated/g) ?? []).length === 2 && !/create policy/i.test(sql));
check("files stay in the private bucket", SCHOOL_BUCKET === "gallery-originals" && !/gallery-previews|getPublicUrl/.test(read("src/app/api/studio/school/photos/[photoId]/finalize/route.ts") + read("src/app/api/photos/route.ts")));
for (const r of ["albums/route.ts", "albums/[id]/route.ts", "albums/[id]/photos/route.ts", "photos/route.ts", "photos/[photoId]/finalize/route.ts"]) {
  const src = read(`src/app/api/studio/school/${r}`);
  const handlers = (src.match(/export async function (GET|POST|PATCH|DELETE)/g) ?? []).length;
  check(`${r}: every handler checks for an admin`, handlers > 0 && (src.match(/await (requireSchoolAdmin|load)\(req/g) ?? []).length >= handlers);
}
check("gallery password cookie reaches the download API", /path: "\/",/.test(read("src/app/api/gallery/verify/route.ts")));

async function portraits() {
  for (const orientation of [1, 3, 6, 8]) {
    const raw = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: "#777" } }).jpeg().withMetadata({ orientation }).toBuffer();
    const { previewBuffer } = await generateWatermarkedImages(raw);
    const m = await sharp(previewBuffer).metadata();
    const tall = orientation >= 5;
    check(`proof works for a photo with orientation ${orientation}`, m.width === (tall ? 1067 : 1600) && m.height === (tall ? 1600 : 1067));
  }
}
portraits().then(() => {
  console.log(`\n${checks - failures}/${checks} checks passed`);
  process.exit(failures ? 1 : 0);
});
