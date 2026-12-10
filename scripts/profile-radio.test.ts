// scripts/profile-radio.test.ts
//
// Karl, 10 Dec 2026: "add a spot on their profile to control radio from their
// page... need to add a limiter in case some songs are loud on radio."
// Pins: the page_radio column + save path, the owner-songs pool filter, the
// profile page wiring, the first-tap start rules, and where the limiter runs.
//
// Run:  npx tsx scripts/profile-radio.test.ts
import fs from "node:fs";
import path from "node:path";
import { limiterSupportedFor, LIMITER_SETTINGS } from "../src/lib/audioLimiter";

let pass = 0;
let fail = 0;
const check = (cond: unknown, label: string) => {
  if (cond) { pass++; console.log(`  ok    ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}`); }
};
const read = (p: string) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");

// --- migration + API ---------------------------------------------------------
const mig = read("supabase/migrations/116_profile_page_radio.sql");
check(/add column if not exists page_radio boolean not null default false/.test(mig), "116 adds page_radio, off by default");

const patch = read("src/app/api/social/profile/route.ts");
check(/"page_radio" in body/.test(patch) && /typeof body\.page_radio !== "boolean"/.test(patch), "PATCH saves page_radio, booleans only");

const pub = read("src/app/api/social/profile/[username]/route.ts");
check(/creative_roles, page_radio"/.test(pub), "public profile read returns page_radio");

const pool = read("src/app/api/radio/pool/route.ts");
check(/searchParams\.get\("owner"\)/.test(pool) && /t\.ownerProfileId === owner/.test(pool), "pool?owner= filters to that member's songs");
check(/UUID_RE\.test\(owner\)/.test(pool), "owner must be a uuid");
check(pool.indexOf('get("owner")') > pool.indexOf("if (!userId)"), "owner pool still requires sign-in");

// --- profile page wiring -----------------------------------------------------
const page = read("src/app/social/profile/[username]/page.tsx");
check(/viewer\?\.isSelf \? \(\s*<ProfileRadioSwitch/.test(page), "owner sees the switch on their own page");
check(/profile\.page_radio \? \(\s*<ProfileRadioBar/.test(page), "visitors get the bar only when the owner turned it on");

const comp = read("src/components/social/profile/ProfileRadio.tsx");
check(/if \(!moved\) tryStart/.test(comp), "a touch that scrolled never starts the radio");
check(/if \(playingRef\.current\) \{\s*doneRef\.current = true;/.test(comp), "never takes over something already playing");
check(/unlockPlayback\(\);\s*playRadio\(s\.tracks, \{ key, hosts: !s\.ownSongs \}\)/.test(comp), "unlocks inside the tap, then plays; host breaks only on the Melori Radio fallback");
check(/barRef\.current\?\.contains\(target\)/.test(comp), "the bar's own buttons don't trigger the auto-start");
check(/\/api\/radio\/pool\?mode=all/.test(comp), "no songs: falls back to Melori Radio");
check(/sessionStorage\.setItem\(OFF_KEY/.test(comp), "turning it off sticks for the visit");

// --- limiter -------------------------------------------------------------
const CHROME_WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const CHROME_ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
const FIREFOX = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14.0; rv:133.0) Gecko/20100101 Firefox/133.0";
const EDGE = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0";
const IPHONE_SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1";
const MAC_SAFARI = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_1) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";

check(limiterSupportedFor(CHROME_WIN), "limiter on: desktop Chrome");
check(limiterSupportedFor(CHROME_ANDROID), "limiter on: Android Chrome");
check(limiterSupportedFor(FIREFOX), "limiter on: Firefox");
check(limiterSupportedFor(EDGE), "limiter on: Edge");
check(!limiterSupportedFor(IPHONE_SAFARI), "limiter off: iPhone Safari (lock screen would stop it)");
check(!limiterSupportedFor(IPHONE_CHROME), "limiter off: iPhone Chrome (WebKit too)");
check(!limiterSupportedFor(MAC_SAFARI), "limiter off: desktop Safari");
check(!limiterSupportedFor(MAC_SAFARI, { platform: "MacIntel", maxTouchPoints: 5 }), "limiter off: iPad posing as a Mac");
check(!limiterSupportedFor(CHROME_ANDROID, { native: true }), "limiter off: inside the native app");
check(LIMITER_SETTINGS.threshold === -18 && LIMITER_SETTINGS.ratio === 4, "limiter settings are the measured ones");

const player = read("src/components/player/PlayerProvider.tsx");
check(/if \(limiterOkRef\.current\) el\.crossOrigin = "anonymous";/.test(player), "CORS mode is set on creation, before any src");
check(/const unlockPlayback = useCallback\(\(\) => \{\s*engageLimiter\(\);/.test(player), "limiter is built/resumed on every gesture, before the one-shot unlock return");
check(/lim\.volume\.gain\.value = v;/.test(player) && !/audio\.volume = volume;/.test(player), "listener volume goes after the limiter; no direct element volume writes left");
check(/audio\.muted \|\| volumeRef\.current === 0/.test(player), "play counting reads the listener's volume, not the element's");
check(/lim\.ctx\.state !== "running"\) void lim\.ctx\.resume/.test(player), "a suspended limiter is resumed on play");

// --- review fixes (PR #550) --------------------------------------------------
check(/if \(onAir\) stopRadio\(\);/.test(comp), "X stops this page's station even while its first song loads");
check(/const gen = selectionGenRef\.current;/.test(player) && /if \(!data\.url\) throw new Error\("no stream url"\);\s*if \(selectionGenRef\.current !== gen\) return;/.test(player), "a load superseded by a newer selection (or stopRadio) never starts");
const mine = read("src/app/social/profile/page.tsx");
check(/<ProfileRadioSwitch profileId=\{view\.id\} username=\{view\.username\} \/>/.test(mine), "the switch is also on /social/profile, where My Profile links go");
check(!/page_radio/.test(read("src/components/social/providers/AuthProvider.tsx")), "AuthProvider's column list is untouched (an unknown column there signs everyone out)");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
