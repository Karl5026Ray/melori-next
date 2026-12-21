import assert from "node:assert/strict";
import { SIOL_COUPLES, seriesById } from "../src/lib/books";
import { CHANNELS } from "../src/lib/channels";

// Say It Out Loud's own page (Karl, 21 Dec 2026) lists books under their
// couple, so a book with no couple would silently drop off the page.
const series = seriesById("say-it-out-loud")!;
const placed = SIOL_COUPLES.flatMap((c) => c.titles);
assert.deepEqual([...placed].sort(), series.books.map((b) => b.title).sort(), "each book has one couple");
for (const c of SIOL_COUPLES) {
  const [a] = c.names.split(" & ");
  for (const t of c.titles) {
    assert.match(series.books.find((b) => b.title === t)!.blurb!, new RegExp(`\\b${a}\\b`), `${t} is about ${c.names}`);
  }
}
assert.ok(CHANNELS.some((c) => c.handle === "SayItOutLoudSeries"), "the page's YouTube link has a channel");
console.log("say-it-out-loud: all assertions passed");
