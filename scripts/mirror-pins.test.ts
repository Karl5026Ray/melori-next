import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PINNED_EXPIRY, UNPINNED_LIFETIME_MS, MAX_PINNED } from "../src/lib/mirrorPinned";

const root = path.resolve(__dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

// Pinned posts never rotate: 'infinity' passes `expires_at > now()` and fails
// the sweep's `expires_at <= now()`.
assert.equal(PINNED_EXPIRY, "infinity");
assert.equal(UNPINNED_LIFETIME_MS, 21 * 24 * 60 * 60 * 1000);
assert.ok(MAX_PINNED >= 2);

// Both feed entry points keep pins out of keyset pages and prepend them.
for (const f of ["src/app/social/mirror/page.tsx", "src/app/api/mirror/feed/route.ts"]) {
  const src = read(f);
  assert.match(src, /\.is\("pinned_at", null\)/, `${f} excludes pinned rows from pages`);
  assert.match(src, /fetchPinnedMirrorPosts/, `${f} prepends pinned posts`);
}
// Only the first API page carries pins.
assert.match(read("src/app/api/mirror/feed/route.ts"), /rawCursor\s*\?\s*\[\]/);
// Pinning is admin-only.
assert.match(read("src/app/api/admin/mirror/[id]/route.ts"), /export async function PATCH[\s\S]*requireAdmin/);
// Migration exists.
assert.match(read("supabase/migrations/106_mirror_pinned_posts.sql"), /add column if not exists pinned_at timestamptz/);
// Captions off in embeds.
assert.match(read("src/lib/youtube.ts"), /cc_load_policy: "0"/);
assert.match(read("src/components/social/video/VideoCard.tsx"), /unloadModule", \["captions"\]/);
console.log("mirror-pins: all assertions passed");
