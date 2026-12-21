// Album buy link (migration 119): only https store links render, the label
// says "Get the album" without naming a store, and both album pages use it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { safeBuyUrl } from "../src/components/GetMusicLink";

assert.equal(safeBuyUrl("https://www.amazon.com/dp/B0HV7Q9DX5"), "https://www.amazon.com/dp/B0HV7Q9DX5");
assert.equal(safeBuyUrl("http://www.amazon.com/dp/B0HV7Q9DX5"), null, "plain http refused");
assert.equal(safeBuyUrl("javascript:alert(1)"), null, "script links refused");
assert.equal(safeBuyUrl("not a url"), null);
assert.equal(safeBuyUrl(null), null);
assert.equal(safeBuyUrl(""), null);

const component = readFileSync("src/components/GetMusicLink.tsx", "utf8");
assert.doesNotMatch(component, />[^<{]*(Amazon|Apple|iTunes)[^<]*</, "no store branding in the visible text");
for (const page of ["src/app/albums/[slug]/page.tsx", "src/app/music/album/[slug]/page.tsx"]) {
  assert.match(readFileSync(page, "utf8"), /<GetMusicLink\s/, `${page} shows the buy link`);
}
assert.match(readFileSync("src/app/albums/[slug]/page.tsx", "utf8"), /single" \? "Get the song"/, "singles say Get the song");
const migration = readFileSync("supabase/migrations/119_album_buy_links.sql", "utf8");
assert.match(migration, /releases[\s\S]*buy_url[\s\S]*studio_albums[\s\S]*buy_url/);
console.log("album buy link: ok");
