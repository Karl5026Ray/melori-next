import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { BOOK_GROUPS, BOOK_SERIES, seriesInGroup } from "../src/lib/books";

// /books is laid out by reader group (Karl, 29 Nov 2026). Every series must sit
// in exactly one group, or it silently drops off the page.
const placed = BOOK_GROUPS.flatMap((g) => g.seriesIds);
for (const s of BOOK_SERIES) {
  assert.equal(placed.filter((id) => id === s.id).length, 1, `${s.id} is in exactly one group`);
}
for (const id of placed) assert.ok(BOOK_SERIES.some((s) => s.id === id), `group points at a real series: ${id}`);
for (const g of BOOK_GROUPS) assert.ok(seriesInGroup(g).length > 0, `${g.id} is not empty`);

// YouTube links on Pip and The Table (Karl, 29 Nov 2026).
const all = BOOK_SERIES.flatMap((s) => s.books);
const pip = all.find((b) => b.title === "Pip Speaks Up");
const table = all.find((b) => b.title === "The Table");
assert.match(pip?.watch?.href ?? "", /^https:\/\/youtu\.be\//, "Pip links to YouTube");
assert.match(table?.watch?.href ?? "", /^https:\/\/youtu\.be\//, "The Table links to YouTube");

// The Melori Band stays a set of ten; its workbook and coloring book have their
// own shelf (Karl, 28 Dec 2026).
assert.equal(BOOK_SERIES.find((s) => s.id === "melori-band")?.books.length, 10, "ten picture books");
const activity = BOOK_SERIES.find((s) => s.id === "melori-band-activity")!;
assert.equal(activity.books.find((b) => b.title === "Study with the Band")?.asin, "B0HWD9VBWV", "the workbook is listed");
for (const b of activity.books) assert.ok(b.coverSrc && fs.existsSync(path.join(__dirname, "../public", b.coverSrc)), `${b.title} has its cover`);

// WOE Second Edition and YARN on Google Play (Karl, 6 Dec 2026).
const woe2 = all.find((b) => b.title === "WOE: Second Edition");
const yarn = all.find((b) => b.title === "YARN");
assert.match(woe2?.url ?? "", /^https:\/\/play\.google\.com\/store\/books\/details\/.*id=YZAwEgAAQBAJ$/, "WOE 2nd Edition links to Google Play");
assert.match(woe2?.badge ?? "", /18\+/, "WOE 2nd Edition is marked adults only");
// The 2nd Edition paperback (Karl, 29 Dec 2026). ISBN 9798168241380 is the
// expanded edition; the original paperback is a different ISBN.
assert.match(woe2?.paperback?.url ?? "", /^https:\/\/bookshop\.org\/.*ean=9798168241380$/, "WOE 2nd Edition paperback links to Bookshop.org");
assert.match(woe2?.paperback?.label ?? "", /18\+/, "the paperback button is marked adults only");
assert.match(yarn?.url ?? "", /^https:\/\/play\.google\.com\/store\/books\/details\/.*id=L1oyEgAAQBAJ$/, "YARN links to Google Play");

const page = fs.readFileSync(path.join(__dirname, "../src/app/books/page.tsx"), "utf8");
assert.match(page, /BOOK_GROUPS\.map/, "page renders the groups");
assert.match(page, /data-testid="book-watch"/, "page shows the watch link");
console.log("books-groups: all assertions passed");

// One share link per collection with its own cover preview (Karl, 29 Nov 2026).
const seriesPage = fs.readFileSync(path.join(__dirname, "../src/app/books/[series]/page.tsx"), "utf8");
const og = fs.readFileSync(path.join(__dirname, "../src/app/books/[series]/opengraph-image.tsx"), "utf8");
assert.match(seriesPage, /generateStaticParams/, "a share page per series");
assert.doesNotMatch(seriesPage, /redirect\(/, "renders, never redirects (Facebook would lose the preview)");
assert.match(og, /coverUrlFor/, "preview built from the real covers");
assert.ok(fs.existsSync(path.join(__dirname, "../public/images/books-og.jpg")), "all-ten artwork exists");
console.log("books-groups: share links ok");

// Share links must open signed out, or Facebook's preview reader gets the door.
void (async () => {
  const { isPublicPath } = await import("../src/proxy");
  for (const p of ["/books", "/books/melori-band", "/books/say-it-out-loud/opengraph-image"]) {
    assert.ok(isPublicPath(p), `${p} is public`);
  }
  console.log("books-groups: share links are public");
})();
