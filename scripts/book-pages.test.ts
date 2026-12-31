import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { BOOK_SERIES, allLiveBooks, bookPagePath, bookSlug, findBook } from "../src/lib/books";

// One page per book (Karl, 5 Dec 2026) so Google can find each book on its own.

// Slugs are URL-safe and readable.
assert.equal(bookSlug({ title: "Biscuit's Big Secret" }), "biscuits-big-secret");
assert.equal(bookSlug({ title: "Was It Just Business?" }), "was-it-just-business");
assert.equal(bookSlug({ title: "Denny: Never Give Up" }), "denny-never-give-up");
assert.equal(bookSlug({ title: "Clover's Big, Beautiful Hair" }), "clovers-big-beautiful-hair");

// Every live book has a unique, findable page; books not out yet have none.
const live = allLiveBooks();
const paths = live.map(({ series, book }) => bookPagePath(series, book));
assert.equal(new Set(paths).size, paths.length, "every book page path is unique");
for (const { series, book } of live) {
  assert.match(bookSlug(book), /^[a-z0-9]+(-[a-z0-9]+)*$/, `clean slug for ${book.title}`);
  assert.equal(findBook(series.id, bookSlug(book))?.book, book, `${book.title} resolves`);
}
for (const s of BOOK_SERIES) {
  for (const b of s.books.filter((b) => b.live === false)) {
    assert.equal(findBook(s.id, bookSlug(b)), undefined, `${b.title} is not out, so no page`);
  }
}
assert.ok(live.length >= 25, `most of the catalog has pages (${live.length})`);

// Without The Blacks is the Complete Edition only (Karl, 27 Dec 2026), and the
// old volume pages still land on it.
const wtb = BOOK_SERIES.find((s) => s.id === "without-the-blacks")!;
assert.deepEqual(wtb.books.map((b) => b.asin), ["B0HNDQHMZT"], "only the Complete Edition is listed");
const config = fs.readFileSync(path.join(__dirname, "../next.config.js"), "utf8");
assert.ok(config.includes("the-beginning|the-builders|the-rise|the-complete-edition"), "old volume links redirect");
assert.ok(config.includes(`destination: '${bookPagePath(wtb, wtb.books[0]!)}'`), "to the Complete Edition's real page");

// Every live book says what it is in a buyer's words, once, and no two match
// word for word within a series (Google drops near-identical titles).
for (const { series, book } of live) {
  assert.ok(book.subject, `${book.title} has a search subject`);
  assert.ok(book.subject!.length <= 70, `${book.title}: subject fits a search result`);
  assert.equal(series.books.filter((b) => b.subject === book.subject).length, 1, `${book.title}: subject is its own`);
}

// The page keeps Karl's rules: the cover links to the store, no Amazon branding,
// structured data, its own link preview, no redirect.
const page = fs.readFileSync(path.join(__dirname, "../src/app/books/[series]/[book]/page.tsx"), "utf8");
assert.match(page, /generateStaticParams/, "built for every live book");
assert.match(page, /"@type": "Book"/, "schema.org Book data");
assert.match(page, /canonical/, "canonical URL");
assert.match(page, /openGraph:[^\n]*images/, "own preview image, not the series collage");
assert.doesNotMatch(page, />[^<]*Amazon[^<]*</, "page text doesn't advertise Amazon");
assert.doesNotMatch(page, /redirect\(/, "renders, never redirects");

// /books links to every book page, and the sitemap lists them.
const shelf = fs.readFileSync(path.join(__dirname, "../src/app/books/page.tsx"), "utf8");
assert.match(shelf, /data-testid="book-about"/, "shelf links to the book pages");
const sitemap = fs.readFileSync(path.join(__dirname, "../src/app/sitemap.ts"), "utf8");
assert.match(sitemap, /allLiveBooks\(\)/, "sitemap lists the book pages");

void (async () => {
  const { isPublicPath } = await import("../src/proxy");
  for (const p of paths) assert.ok(isPublicPath(p), `${p} opens signed out`);
  console.log(`book-pages: all assertions passed (${live.length} pages)`);
})();
