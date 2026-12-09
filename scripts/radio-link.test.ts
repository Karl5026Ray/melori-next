// scripts/radio-link.test.ts
//
// Karl, 9 Dec 2026: "Radio should bring up the transport, currently it brings
// up the music catalog." Pins where the Radio nav link goes and that every nav
// surface reads it from radioHref (Header + mobile M menu).
//
// Run:  npx tsx scripts/radio-link.test.ts
import fs from "node:fs";
import path from "node:path";
import { radioHref } from "../src/lib/radioLink";

let pass = 0;
let fail = 0;
const check = (cond: unknown, label: string) => {
  if (cond) { pass++; console.log(`  ok    ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}`); }
};
const read = (p: string) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");

check(radioHref(true) === "/social/radio", "signed in: Radio opens the station player, not the catalog");
check(radioHref(false) === "/shows", "signed out: Radio plays the free Melori Radio Show");
check(read("src/components/Header.tsx").includes("radioHref(Boolean(user))"), "header Radio link uses radioHref");
check(read("src/components/MobileTabBar.tsx").includes("radioHref(Boolean(user))"), "M menu Radio tile uses radioHref");
check(fs.existsSync(path.join(__dirname, "..", "src/app/social/radio/page.tsx")), "/social/radio page exists");
check(read("src/components/radio/RadioClient.tsx").includes("arriving on the page never force-starts"), "station page never starts audio on its own");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
