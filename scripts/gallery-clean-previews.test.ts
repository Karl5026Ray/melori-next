// scripts/gallery-clean-previews.test.ts
//
// Karl, 9 Dec 2026: take the watermark off every image on the PUBLIC
// photography page; leave private client galleries alone; never "clean"
// pixels in software (rebuild only from clean originals, flag the rest).
//
// Run:  npx tsx scripts/gallery-clean-previews.test.ts
import fs from "node:fs";
import path from "node:path";
import { cleanKeyFor, isCleanPreviewKey } from "../src/lib/gallery-clean";

let pass = 0;
let fail = 0;
const check = (cond: unknown, label: string) => {
  if (cond) { pass++; console.log(`  ok    ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}`); }
};
const read = (p: string) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");

console.log("keys");
check(cleanKeyFor("a/b/c/preview.jpg") === "a/b/c/preview-clean.jpg", "browser-upload key gets -clean");
check(cleanKeyFor("a/b/x_thumb.jpg") === "a/b/x_thumb-clean.jpg", "CLI key gets -clean");
check(cleanKeyFor("a/b/c/preview-clean.jpg") === "a/b/c/preview-clean.jpg", "already-clean key unchanged");
check(isCleanPreviewKey("a/thumb-clean.jpg") && !isCleanPreviewKey("a/thumb.jpg"), "clean key detection");

console.log("scope: public portfolio only");
const mig = read("supabase/migrations/115_gallery_clean_previews.sql");
check(/watermark_previews boolean not null default true/.test(mig), "every gallery keeps its watermark by default");
check(/set watermark_previews = false\s+where slug = 'karl-ray-photography-477a15ee'/.test(mig), "only the public portfolio is switched off");
check(read("src/lib/karlray.ts").includes('"karl-ray-photography-477a15ee"'), "that slug is the portfolio /photography opens");
const rebuild = read("src/app/api/studio/gallery/[id]/rebuild-previews/route.ts");
check(/watermark_previews !== false\)[\s\S]{0,80}status: 409|if \(gallery\.watermark_previews !== false\)/.test(rebuild), "rebuild refuses galleries that keep their watermark");
check(/photographer_id !== userId && !isAdmin/.test(rebuild), "rebuild is owner/admin only");

console.log("rebuild from clean originals only");
check(/from\(ORIGINALS_BUCKET\)\.download\(row\.storage_key\)/.test(rebuild), "previews are rebuilt from the private original");
check(/generateWatermarkedImages\(source, \{ watermark: false \}\)/.test(rebuild), "rebuilt without a stamp");
check(/fail\("no clean original on file"\)/.test(rebuild) && /fail\("clean original could not be found"\)/.test(rebuild), "missing originals are reported, not patched");
check(!/inpaint|remove.?watermark.?pixels|blur\(/i.test(rebuild), "no software 'cleaning' of watermarked pixels");

check(/gallery\.cover_image_key === row\.thumbnail_key[\s\S]{0,200}update\(\{ cover_image_key: coverNext \}\)/.test(rebuild), "gallery cover follows its photo to the clean copy");

console.log("new uploads");
const lib = read("src/lib/gallery-watermark.ts");
check(/const stamp = opts\.watermark !== false;/.test(lib) && (lib.match(/stamp \?/g) ?? []).length === 2, "pipeline can skip the stamp on preview and thumbnail");
const fin = read("src/app/api/studio/gallery/[id]/images/finalize/route.ts");
check(/const clean = gallery\.watermark_previews === false;/.test(fin) && /watermark: !clean/.test(fin), "phone/browser uploads to the portfolio are clean");
const up = read("src/app/api/gallery/upload/route.ts");
check(/cleanPreviews = existing\.watermark_previews === false/.test(up) && /watermark: false/.test(up), "CLI uploads to the portfolio are rebuilt clean");

console.log("owner panel");
const tools = read("src/app/gallery/[slug]/OwnerTools.tsx");
check(/rebuild-previews/.test(tools) && /Remove watermarks from/.test(tools), "owner sees a Remove watermarks button");
check(/still show a watermark/.test(tools), "owner is told which photos had no clean original");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
