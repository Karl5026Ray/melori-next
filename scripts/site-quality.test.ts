// Site audit, 23 Dec 2026. Pins the repairs that are easy to undo by accident:
// right-sized pictures, real 404s, cached public pages, page tags, share card.
// Run: npm run test:site-quality
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { canResize, imgAt, imgProps, imgToday, IMG_WIDTHS } from "@/lib/img";
import { metaText } from "@/lib/metaText";
import { APP_SEGMENTS, isKnownSection } from "@/lib/appSegments";
import { ANDROID_STRIP_BOOTSTRAP } from "@/lib/androidBeta";

const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
let failed = 0;
const check = (name: string, ok: boolean) => {
  console.log(`${ok ? "✓" : "✗"} ${name}`);
  if (!ok) failed += 1;
};

const COVER = "https://ouvovhwizsuhjxxmccex.supabase.co/storage/v1/object/public/covers/a/1_x.png";
check("covers are resized", imgAt(COVER, 200).startsWith("/_next/image?url=https%3A%2F%2Fouvov") && imgAt(COVER, 200).includes("&w=256&"));
check("srcSet lists every width", imgProps(COVER, "50vw").srcSet!.split(", ").length === IMG_WIDTHS.length);
check("same-site absolute URLs become local", imgAt("https://melorimusic.org/radio/a.jpg", 64) === "/_next/image?url=%2Fradio%2Fa.jpg&w=64&q=75");
for (const [what, src] of [
  ["signed URLs", COVER.replace("/public/", "/sign/") + "?token=1"],
  ["watermarked previews", COVER.replace("covers/", "gallery-previews/")],
  ["the swappable header photo", COVER.replace("covers/a", "images/site")],
  ["Amazon covers", "https://m.media-amazon.com/images/I/x.jpg"],
  ["another site's Storage", "https://evil.supabase.co/storage/v1/object/public/a.png"],
  ["SVGs", "/images/a.svg"],
  ["protocol-relative URLs", "//evil.test/a.png"],
] as const) check(`left alone: ${what}`, !canResize(src) && imgAt(src, 64) === src);

check("the header photo gets a new address each day", imgToday(COVER, 750, new Date("2026-12-23")).includes("%3Fd%3D2026-12-23&w=750&"));

check("short text untouched", metaText("Hello  there.") === "Hello there.");
const long = metaText("word ".repeat(80));
check("long text cut at a word, 160 max", long.length <= 160 && long.endsWith("word…"));
check("cut at a sentence when one fits", metaText("A".repeat(100) + ". " + "b ".repeat(80)) === "A".repeat(100) + ".");

const hasPage = (dir: string): boolean =>
  readdirSync(dir).some((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? hasPage(p) : /^(page|route)\.tsx?$/.test(f);
  });
const app = join(root, "src/app");
const missing = readdirSync(app).filter(
  (d) => d !== "api" && statSync(join(app, d)).isDirectory() && hasPage(join(app, d)) && !APP_SEGMENTS.has(d),
);
check(`every section is listed in appSegments.ts ${missing.join(" ")}`, missing.length === 0);
check("members' pages are still gated", ["/settings", "/social/messages/1", "/music", "/studio"].every(isKnownSection));
check("made-up addresses are not", !isKnownSection("/nope") && !isKnownSection("/nope/social"));

for (const p of ["artists/page.tsx", "artists/[slug]/page.tsx", "albums/[slug]/page.tsx", "music/album/[slug]/page.tsx", "karlray/page.tsx", "gallery/page.tsx"]) {
  const s = read(`src/app/${p}`);
  check(`${p} is cached, never no-store`, /export const revalidate = 60/.test(s) && !/dynamic = "force-dynamic"/.test(s) && !s.includes("getSupabaseAdmin("));
}
for (const p of ["gallery", "books", "catalog", "artists", "faces", "spaces", "cinema", "radio", "listen", "support", "privacy", "terms"])
  check(`/${p} names its own address`, read(`src/app/${p}/page.tsx`).includes(`canonical: "/${p}"`));

const png = readFileSync(join(root, "public/images/og-card.png"));
check("share card is really 1200x630", png.readUInt32BE(16) === 1200 && png.readUInt32BE(20) === 630);
check("logo file stays small", statSync(join(root, "public/logo/logo.png")).size < 60_000 && statSync(join(root, "public/favicon.png")).size < 60_000);
check("card exists", existsSync(join(root, "public/images/og-card.png")));

const strip = (userAgent: string, pathname = "/music", hostname = "melorimusic.org", dismissed: string | null = null) => {
  let on = false;
  vm.runInNewContext(ANDROID_STRIP_BOOTSTRAP, {
    navigator: { userAgent },
    location: { pathname, hostname },
    localStorage: { getItem: () => dismissed },
    matchMedia: () => ({ matches: false }),
    document: { documentElement: { dataset: {}, setAttribute: () => (on = true) } },
  });
  return on;
};
const A = "Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/126 Mobile";
check("strip: Android web only", strip(A) && !strip("iPhone Safari") && !strip(`${A} MeloriApp`));
check("strip: not on /android, /admin or the door", !strip(A, "/android") && !strip(A, "/admin/x") && !strip(A, "/", "melori.org") && strip(A, "/androids"));
check("strip: stays dismissed", !strip(A, "/music", "melorimusic.org", "1"));

if (failed) {
  console.error(`\n${failed} failed`);
  process.exit(1);
}
console.log("\nAll site-quality checks passed");
