import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import manifest from "../src/app/manifest";

// Turning the phone sideways on Melori Mirror goes full screen (Karl, 21 Dec 2026).
const read = (p: string) => readFileSync(path.join(__dirname, "..", p), "utf8");
const css = read("src/app/globals.css");
const feed = read("src/components/social/mirror/MirrorFeed.tsx");
const card = read("src/components/social/video/VideoCard.tsx");

assert.match(css, /@media \(min-aspect-ratio: 3\/2\) and \(max-height: 500px\) and \(pointer: coarse\) \{\s*\.mirror-feed/, "phones held sideways only");
assert.match(feed, /mirror-viewport mirror-feed/, "the feed is what fills the screen");
assert.match(feed, /container\.scrollTop = activeIndexRef\.current \* height/, "rotating keeps the same post");
assert.equal(card.match(/mirror-landscape-hide/g)?.length, 4, "text, shading and side buttons step aside");
const sound = card.slice(card.indexOf('data-testid="card-sound-toggle"'), card.indexOf('data-testid="card-sound-toggle"') + 200);
assert.doesNotMatch(sound, /mirror-landscape-hide/, "the sound button stays");
assert.notEqual(manifest().orientation, "portrait", "the installed app may rotate");
// Every other player (Karl: "fix all of the 1920x1080 videos to work as well").
assert.match(read("src/app/layout.tsx"), /<RotateToFill \/>/, "runs on every page");
assert.match(css, /video\[data-watching\],\s*iframe\[data-watching\]/, "the watched player fills the screen");
for (const p of ["src/app/video/page.tsx", "src/components/social/talent/DropCard.tsx"]) {
  assert.match(read(p), /enablejsapi=1[^\n]*\n\s*data-rotate-fill/, `${p}: YouTube player takes part`);
}
assert.match(read("src/components/books/SayItOutLoudPage.tsx"), /enableJsApi: true[^\n]*\n\s*data-rotate-fill/, "series page takes part");
console.log("mirror-landscape: all assertions passed");
