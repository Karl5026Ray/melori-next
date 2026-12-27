// scripts/home-door.test.ts
//
// Pins the new signed-out homepage (Karl's build list, 2 Dec 2026):
//   1. The book count is counted from src/lib/books.ts, never typed in.
//   2. Every book the homepage names still resolves to a cover and a store link,
//      so renaming a book can't silently empty a section.
//   3. Wiring: the page reads the counts and covers from those helpers, keeps
//      the six doors on public pages, puts sign-up last, and stays cached.
//
// Run:  npx tsx scripts/home-door.test.ts
import fs from "node:fs";
import path from "node:path";
import { BOOK_SERIES } from "../src/lib/books";
import { FEATURED_SAMPLES, homeBook, liveBookCount, START_HERE, formatCount } from "../src/lib/homeDoor";

let pass = 0;
let fail = 0;
const check = (cond: unknown, label: string) => {
  if (cond) { pass++; console.log(`  ok    ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}`); }
};

const manual = BOOK_SERIES.reduce((n, s) => n + s.books.filter((b) => b.live !== false).length, 0);
check(liveBookCount() === manual, `book count is derived from the books list (${manual})`);
check(liveBookCount([{ id: "x", name: "x", audience: "", description: "", books: [{ title: "a" }, { title: "b", live: false }] }]) === 1,
  "a book marked live:false is not counted");

const picks: [string, string][] = [
  ["melori-band", "Pip Speaks Up"],
  ["without-the-blacks", "The Beginning"],
  ["without-the-blacks", "The Complete Edition"],
  ["was-it-just-business", "Was It Just Business?"],
  ["say-it-out-loud", "The Table"],
  ["woe", "WOE"],
];
for (const [series, title] of picks) {
  const b = homeBook(series, title);
  check(b && b.cover && b.href.startsWith("http"), `homepage book "${title}" has a cover and a store link`);
}
check(homeBook("woe", "No Such Book") === null, "an unknown book resolves to null, not a broken card");
check(
  BOOK_SERIES.find((s) => s.id === START_HERE.seriesId)?.books.some((b) => b.title === START_HERE.title) &&
    START_HERE.clip.src.endsWith(".mp4"),
  "Start here plays Plus One and its book is in the Say It Out Loud list",
);
check(formatCount(1234) === "1,234", "counts are formatted with a comma");

const root = path.resolve(__dirname, "..");
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const page = strip(fs.readFileSync(path.join(root, "src/app/platform/page.tsx"), "utf8"));
check(/liveBookCount\(\)/.test(page) && !/\b2[0-9] books\b/.test(page), "the page uses the live book count, no typed-in number");
check(/trackCount/.test(page) && !/\d{3}\+? tracks/.test(page), "the page uses the live track count, no typed-in number");
check(!/force-dynamic/.test(page) && /export const revalidate = \d+/.test(page), "the page is cached (ISR)");
// YARN is released (Google Play, 6 Dec 2026), so it may be on the homepage now,
// but only while its book entry is live.
check(BOOK_SERIES.find((s) => s.id === "yarn")?.books[0]?.live !== false, "YARN is only on the homepage while it is live");
check(!/Morocco|morocco/.test(page), "the Morocco card is off the homepage");
check(!/[Pp]review before password|free previews|[Pp]review it here/.test(page), "no song-preview promises");
for (const p of ["/music", "/books", "/shows", "/cinema", "/spaces"]) {
  check(page.includes(`app("${p}")`), `a door goes to ${p}`);
}
check(/app\(PORTFOLIO_URL\)/.test(page), "the Photography door opens the gallery");
check(page.lastIndexOf("<DoorSignup") > page.indexOf('id="inside"'), "sign-up sits below the six doors");

const server = fs.readFileSync(path.join(root, "src/lib/homeDoor.server.ts"), "utf8");
check(/getSupabaseCatalogReader/.test(server) && !/getSupabaseAdmin\(\)/.test(server), "live reads use the cached catalog reader");
check(/type\.is\.null,type\.neq\.show/.test(server), "the track count keeps untyped songs and drops radio shows");

// WOE audio removed (Karl, 6 Dec 2026): the Chapter 27 recording was from the
// 18+ edition. The WOE book carries no sample, the file is gone, and the
// homepage card is a plain link to the book.
{
  const woe = BOOK_SERIES.find((s) => s.id === "woe")?.books.find((b) => b.title === "WOE");
  check(!!woe && !woe.listen, "the WOE book has no audio sample");
  check(!fs.existsSync(path.join(root, "public/audio/woe-ch27-sample.mp3")), "the 18+ Chapter 27 file is gone");
  check(!/SampleCardLink book=\{woeBook\}/.test(page) && /href="\/books\/woe\/woe"/.test(page), "the homepage WOE card links to the book, no audio");
  check(!/Chapter 27/.test(page), "no Chapter 27 wording on the homepage");
  const sample = fs.readFileSync(path.join(root, "src/components/books/BookSample.tsx"), "utf8");
  check(/sourceType: "voice"/.test(sample), "samples play as static files, never through the members-only stream route");
  // Penthouse-arrival clip (Karl, 6 Dec 2026): on the book page and as a
  // silent preview on the homepage card. Files ship with the site.
  check(!!woe?.clip && fs.existsSync(path.join(root, "public", woe.clip.src)) && fs.existsSync(path.join(root, "public", woe.clip.poster)), "the WOE clip and poster ship with the site");
  const lazyVideo = fs.readFileSync(path.join(root, "src/components/door/LazyVideo.tsx"), "utf8");
  check(/woeBook\.clip/.test(page) && /<LazyVideo/.test(page) && /\n\s+muted\n/.test(lazyVideo), "the homepage WOE card plays the clip muted");
  // Both WOE covers sit under the clip in the same card (Karl, 6 Dec 2026).
  check(/data-testid="woe-card-covers"/.test(page) && page.indexOf("woe-clip-preview") < page.indexOf("woe-card-covers"), "WOE covers sit under the clip in the card");
  check(BOOK_SERIES.find((s) => s.id === "woe")!.books.length === 2, "the WOE series has both editions for the card");
  const bookPage = fs.readFileSync(path.join(root, "src/app/books/[series]/[book]/page.tsx"), "utf8");
  const clip = fs.readFileSync(path.join(root, "src/components/books/BookClip.tsx"), "utf8");
  check(/<BookClip book=\{book\}/.test(bookPage) && /controls/.test(clip), "book pages show the clip with controls");
  check(/onPlay=/.test(clip) && /player\.pause\(\)/.test(clip) && /hushShows\(\)/.test(clip), "playing the clip pauses the shared player and shows");
}

// Was It Just Business? Chapter 1 (Karl, 6 Dec 2026): a sample on the book,
// and the homepage card plays it and opens the book page.
{
  const wijb = BOOK_SERIES.find((s) => s.id === "was-it-just-business")?.books[0];
  check(!!wijb?.listen && fs.existsSync(path.join(root, "public", wijb.listen.src)), "Was It Just Business? Chapter 1 ships with the site");
  check(/SampleCardLink[\s\S]{0,80}book=\{wijbBook\}/.test(page) && /\/books\/was-it-just-business\/was-it-just-business/.test(page), "the homepage card plays Chapter 1 and opens the book page");
}
// The founder section links WOE: Second Edition and YARN too (Karl, 6 Dec 2026).
check(/homeBook\("woe", "WOE: Second Edition"\)/.test(page) && /homeBook\("yarn", "YARN"\)/.test(page) && /books\.woe2, books\.yarn/.test(page), "founder section lists WOE 2nd Edition and YARN");

// YARN Chapter 29 sample (Karl, 6 Dec 2026).
{
  const yarn = BOOK_SERIES.find((s) => s.id === "yarn")?.books[0];
  check(!!yarn?.listen && fs.existsSync(path.join(root, "public", yarn.listen.src)), "YARN Chapter 29 ships with the site");
}

// "/" is the homepage for everyone; members get Music instead of sign-up
// (Karl, 2 Dec 2026).
{
  const proxy = fs.readFileSync(path.join(root, "src/proxy.ts"), "utf8");
  const routeIdx = proxy.indexOf("routePlatformHost(request, pathname);");
  const homeIdx = proxy.indexOf('if (pathname === "/") return rewriteToDoor(request);', routeIdx);
  check(routeIdx > 0 && homeIdx > routeIdx && proxy.slice(routeIdx, homeIdx).split("\n").length < 15,
    "\"/\" serves the homepage to everyone, signed in or not");
  const rawPage = fs.readFileSync(path.join(root, "src/app/platform/page.tsx"), "utf8");
  check(/door-member-only[^>]*>\s*Music\s*</.test(rawPage.replace(/\n/g, " ")) ||
    (rawPage.includes('href={app("/music")}') && rawPage.includes("door-member-only")),
    "members get a Music button to the collection");
  check(/id="join" className="door-guest-only/.test(rawPage), "members don't see the sign-up form");
  const css = fs.readFileSync(path.join(root, "src/app/auth-door.css"), "utf8");
  check(css.includes("html:not([data-melori-member]) body:has(.auth-door-shell) > header"),
    "members keep the site menu on the homepage");
  const layout = fs.readFileSync(path.join(root, "src/app/platform/layout.tsx"), "utf8");
  check(layout.includes("data-melori-member") && layout.includes("melori-auth"),
    "member flag is set before first paint from the session cookie");
}

// This week's single plays without an account from Karl's own sample cut,
// separate from the catalog master.
{
  const rawPage = fs.readFileSync(path.join(root, "src/app/platform/page.tsx"), "utf8");
  check(rawPage.includes("<FeaturedSingleCard"), "the single card plays on tap");
  const card = fs.readFileSync(path.join(root, "src/components/door/FeaturedSingleCard.tsx"), "utf8");
  // The sample is looked up by release slug, so a new single can never play
  // the last one's audio (Karl, 26 Dec 2026).
  const server = fs.readFileSync(path.join(root, "src/lib/homeDoor.server.ts"), "utf8");
  const slug = server.match(/FEATURED_SINGLE_SLUG = "([^"]+)"/)?.[1] ?? "";
  const sample = FEATURED_SAMPLES[slug];
  check(!!sample && sample.startsWith("/audio/") && !card.includes("/api/"),
    "the single plays Karl's static sample, never the members-only stream");
  const file = sample ? path.join(root, "public", sample) : "";
  check(!!file && fs.existsSync(file), "the single's sample file exists under /public");
  if (file && fs.existsSync(file)) {
    const mb = fs.statSync(file).size / 1e6;
    check(mb < 3, `the single's sample stays small enough for phones (${mb.toFixed(1)} MB)`);
  }
  check(!fs.existsSync(path.join(root, "src/app/api/door/featured-single")),
    "no public route signs catalog audio");
}


// One sound at a time: the radio card plays on its own <audio>, so the single
// and the WOE sample must stop it before they start.
for (const f of ["src/components/door/FeaturedSingleCard.tsx", "src/components/books/BookSample.tsx"]) {
  const src = fs.readFileSync(path.join(root, f), "utf8");
  check(/hushShows\(\);[^\n]*\n\s*player\.unlockPlayback\(\);/.test(src), `${path.basename(f)} stops the radio show before it plays`);
}


// Cinema and Spaces show a sample phone screen of the room from inside, built
// from the room's own components with Karl's artists in the seats (26 Dec 2026),
// never member data on a public page.
for (const [page, comp] of [["src/app/spaces/page.tsx", "SpacesPhoneSample"], ["src/app/cinema/page.tsx", "CinemaPhoneSample"]]) {
  const src = fs.readFileSync(path.join(root, page), "utf8");
  check(/sample=\{/.test(src) && src.includes(`<${comp} />`), `${page.split("/")[2]} shows a sample phone screen`);
  const c = fs.readFileSync(path.join(root, `src/components/marketing/samples/${comp}.tsx`), "utf8");
  check(!/supabase|fetch\(|\/api\//i.test(c), `${comp} uses no live data`);
}
{
  const faces = fs.readdirSync(path.join(root, "public/samples/faces")).filter((f) => f.endsWith(".jpg"));
  check(faces.length === 12, `12 fictional sample faces are in /public (${faces.length})`);
}


// The booking line is the Google Voice front desk (Karl, 2 Dec 2026); the old
// AgentPhone line is being retired and must not come back.
{
  const raw = fs.readFileSync(path.join(root, "src/app/platform/page.tsx"), "utf8");
  check(raw.includes('href="tel:+12194404694"') && raw.includes("(219) 440-4694"), "Photography books through (219) 440-4694");
  check(!/219-1346|2191346/.test(raw), "the retired (773) 219-1346 line is gone");
}

console.log(`\n${pass}/${pass + fail} checks passed`);
if (fail) process.exit(1);
