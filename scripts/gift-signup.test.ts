import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { GIFTS, giftForSeries, validateGiftSignup } from "../src/lib/gifts";
import { BOOK_SERIES } from "../src/lib/books";

// Free gift for an email (Karl, 5 Dec 2026).

// Every gift file exists and is a real PDF.
for (const g of GIFTS) {
  const file = path.join(__dirname, "../public", g.file);
  assert.ok(fs.existsSync(file), `${g.file} exists`);
  assert.equal(fs.readFileSync(file).subarray(0, 4).toString(), "%PDF", `${g.file} is a PDF`);
  for (const id of g.seriesIds) assert.ok(BOOK_SERIES.some((s) => s.id === id), `${g.id} points at a real series ${id}`);
}
assert.equal(new Set(GIFTS.map((g) => g.id)).size, GIFTS.length, "gift ids unique");

// Book pages offer the matching gift first.
assert.equal(giftForSeries("woe").id, "woe-chapter-one");
assert.equal(giftForSeries("hikari-discovers").id, "hikari-coloring");
assert.ok(giftForSeries("say-it-out-loud"), "every series gets some gift");
// First chapters (Karl, 6 Dec 2026): each book page offers its own chapter.
assert.equal(giftForSeries("was-it-just-business").id, "wijb-chapter-one");
assert.equal(giftForSeries("without-the-blacks").id, "wtb-chapter-one");
assert.equal(giftForSeries("yarn").id, "yarn-chapter-one");
assert.equal(giftForSeries("right-before-my-song").id, "rbms-chapter-one");
assert.equal(giftForSeries("denny").id, "denny-opening");
for (const g of GIFTS) assert.ok(fs.statSync(path.join(__dirname, "../public", g.file)).size < 3_000_000, `${g.file} stays small for phones`);

// Validation.
const ok = validateGiftSignup({ email: "  Reader@Example.COM ", firstName: " Ann  Lee ", giftId: "woe-chapter-one" });
assert.ok(ok.ok && ok.value.email === "reader@example.com" && ok.value.firstName === "Ann Lee", "normalises input");
assert.equal(validateGiftSignup({ email: "nope", giftId: "woe-chapter-one" }).ok, false, "bad email refused");
assert.equal(validateGiftSignup({ email: "a@b.co", giftId: "not-a-gift" }).ok, false, "unknown gift refused");

// The route records consent honestly, never leaks DB errors, and hands back the download.
const route = fs.readFileSync(path.join(__dirname, "../src/app/api/gift/route.ts"), "utf8");
assert.match(route, /upsert_contact_signup/, "uses the shared contact list");
assert.match(route, /p_source: `gift:\$\{gift\.id\}`/, "records which gift");
assert.match(route, /rateLimit\(/, "rate limited");
assert.match(route, /company/, "honeypot");
assert.match(route, /download: gift\.file/, "download returned to the page");
assert.doesNotMatch(route, /error\.message/, "no raw database errors to the browser");

// The form tells readers they're joining the list.
const form = fs.readFileSync(path.join(__dirname, "../src/components/books/GiftSignup.tsx"), "utf8");
assert.match(form, /occasional email/, "consent line shown");
assert.match(form, /<select/, "gifts are picked from a dropdown");

// The PDFs open signed out (static files skip the proxy matcher), and /api is outside it.
const proxy = fs.readFileSync(path.join(__dirname, "../src/proxy.ts"), "utf8");
assert.match(proxy, /\(\?!api\/\|_next\/\|favicon\.ico\|\.\*\\\\\.\.\*\)/, "files and /api skip the wall");

console.log("gift-signup: all assertions passed");
