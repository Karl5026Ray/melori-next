// scripts/play-signup.test.ts
//
// Karl, 24 Dec 2026: a visitor with no account tapped "Play free" on an album
// page and nothing happened. The stream route answers 401 (music is free, not
// anonymous), but the message had nowhere to show. The tap now opens the free
// sign-up and returns to the same page.
//
// Run:  npx tsx scripts/play-signup.test.ts
import fs from "node:fs";
import path from "node:path";
import { registerHrefForCurrentPage } from "../src/lib/authReturn";
import { safeNextPath } from "../src/lib/mediaSetupMarker";

let pass = 0;
let fail = 0;
const check = (cond: unknown, label: string) => {
  if (cond) { pass++; console.log(`  ok    ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}`); }
};
const read = (p: string) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");

// --- the link ----------------------------------------------------------------
(globalThis as any).window = { location: { pathname: "/albums/life-with-u", search: "?ref=tiktok" } };
const href = registerHrefForCurrentPage();
const next = new URL(href, "https://melorimusic.org").searchParams.get("next");
check(href.startsWith("/register?next="), "opens the free sign-up page");
check(next === "/albums/life-with-u?ref=tiktok", "carries the page they were on");
check(safeNextPath(next, "/fallback") === "/albums/life-with-u?ref=tiktok", "sign-up accepts that return path");

// --- the wiring --------------------------------------------------------------
const player = read("src/components/player/PlayerProvider.tsx");
const branch = player.slice(
  player.indexOf('name === "SignInRequired"'),
  player.indexOf("} else if (radioModeRef.current) {"),
);
check(/router\.push\(registerHrefForCurrentPage\(\)\)/.test(branch), "a 401 on play opens sign-up");
check(/shouldPlay &&/.test(branch), "only when playback was asked for");
check(/!radioModeRef\.current &&/.test(branch), "never from radio");
check(/selectionGenRef\.current === gen &&/.test(branch), "never for a selection that was replaced");
check(/!hasSessionCookie\(document\.cookie\)/.test(branch), "never for someone who has a session");

const register = read("src/app/register/page.tsx");
check(/social\/auth\?next=\$\{encodeURIComponent\(next\)\}/.test(register), "sign-up's Sign In link keeps the return page");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
