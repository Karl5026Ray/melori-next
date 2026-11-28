import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

// Mirror text overlay (Karl, 28 Nov 2026): fades after a few seconds, returns on
// touch, and a text button beside the sound button hides it entirely.
const src = fs.readFileSync(path.join(__dirname, "../src/components/social/video/VideoCard.tsx"), "utf8");
assert.match(src, /const OVERLAY_IDLE_MS = \d+;/, "idle timeout defined");
assert.match(src, /data-testid="card-text-overlay"/, "overlay block tagged");
assert.match(src, /showText \? "opacity-100" : "opacity-0 \[&_a\]:pointer-events-none"/, "overlay fades and its links go inert");
assert.match(src, /data-testid="card-text-toggle"/, "text button exists");
assert.match(src, /let feedTextOn = true;/, "text choice carries through the feed");
assert.match(src, /onPointerDown=\{\(e\) => \{\s*wakeOverlay\(\);\s*handleTapSurface\(e\);/, "touching the card wakes the text");
assert.match(src, /aria-hidden=\{!showText\}/, "hidden overlay is hidden from screen readers");
assert.equal((src.match(/tabIndex=\{showText \? undefined : -1\}/g) || []).length, 3, "hidden overlay links can't be tabbed to");
console.log("mirror-text-overlay: all assertions passed");
