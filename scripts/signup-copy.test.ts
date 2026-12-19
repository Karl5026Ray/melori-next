/* eslint-disable no-console */
// scripts/signup-copy.test.ts
//
// Pins the signup fixes from the Skip report (Dec 2026) and Karl + Tyrone's
// brief (18 Dec 2026):
//   1. The "Create free account" button never sits greyed out waiting on the
//      age box; an unticked box explains itself next to the box.
//   2. One button phrase and one access line, from src/lib/signupCopy.ts.
//   3. Karl can see and download the /books free-gift emails (/admin/contacts).
//
// Run:  npx tsx scripts/signup-copy.test.ts

import fs from "node:fs";
import path from "node:path";
import { ACCESS_LINE, HERO_LINE, HERO_TITLE, SIGN_IN_PATH, SIGNUP_CTA } from "@/lib/signupCopy";

let checks = 0;
let failures = 0;
function expect(label: string, actual: unknown, wanted: unknown) {
  checks += 1;
  const a = JSON.stringify(actual);
  const w = JSON.stringify(wanted);
  if (a === w) console.log(`  ok    ${label}`);
  else {
    failures += 1;
    console.log(`  FAIL  ${label} — got ${a}, wanted ${w}`);
  }
}

const root = path.join(__dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

console.log("copy");
expect("CTA phrase", SIGNUP_CTA, "Create free account");
expect("access line says play is free", /Press play free/.test(ACCESS_LINE), true);
expect("access line says what an account unlocks", /free account unlocks every full song/.test(ACCESS_LINE), true);
expect("Karl's hero line kept", HERO_TITLE.startsWith("Melori — it's not just about music"), true);
expect("hero line names the creator home", /independent creator's home/.test(HERO_LINE), true);
expect("one sign-in path", SIGN_IN_PATH, "/social/auth");

console.log("signup button");
for (const f of ["src/components/door/DoorSignup.tsx", "src/app/register/page.tsx"]) {
  const s = read(f);
  expect(`${f}: button not disabled by the age box`, /disabled=\{[^}]*ageAttested/.test(s), false);
  expect(`${f}: unticked box flagged next to the box`, /missing=\{ageMissing\}/.test(s), true);
  expect(`${f}: button says Create free account`, /"Create free account"/.test(s), true);
}
const age = read("src/components/auth/AgeAttestation.tsx");
expect("hint line above the box", /AGE_ATTESTATION_HINT/.test(age), true);
expect("no native required bubble", /\n\s+required\n/.test(age), false);

console.log("one phrase everywhere");
expect("join section uses the access line", /\{ACCESS_LINE\}/.test(read("src/components/door/DoorSignup.tsx")), true);
const door = read("src/app/platform/page.tsx");
expect("door: no 'Join free'", /Join free/.test(door), false);
expect("door: hero uses Karl's line", /\{HERO_TITLE\}/.test(door) && /\{HERO_LINE\}/.test(door), true);
expect("door: access line on first screen", /data-testid="door-access">\{ACCESS_LINE\}/.test(door), true);
expect("door: rooms named under the hero", /data-testid="door-rooms"/.test(door), true);
expect("door: sign in goes to the one path", /app\(SIGN_IN_PATH\)/.test(door), true);
expect("header: no 'Create a Profile' button", />\s*Create a Profile\s*</.test(read("src/components/Header.tsx")), false);
const auth = read("src/components/AuthForm.tsx");
expect("sign-in page: no 'OS for independent music'", /OS for independent music/.test(auth), false);
expect("sign-in page: no 'Sign Up' link", />\s*Sign Up\s*</.test(auth), false);
expect("register title", /title: \{ absolute: "Create Your Free Melori Account" \}/.test(read("src/app/register/layout.tsx")), true);
expect("/login points canonical at /social/auth", /canonical: "\/social\/auth"/.test(read("src/app/login/page.tsx")), true);

console.log("books gift emails");
const api = read("src/app/api/admin/contacts/route.ts");
expect("contacts API is admin-gated", /requireAdmin/.test(api), true);
expect("CSV guards against formulas", /\[=\+\\-@\\t\\r\]/.test(api), true);
expect("gift form has a submit button", /type="submit"[\s\S]*Send my gift/.test(read("src/components/books/GiftSignup.tsx")), true);
expect("dashboard links /admin/contacts", /href="\/admin\/contacts"/.test(read("src/app/admin/dashboard/page.tsx")), true);

console.log(`\nsignup-copy: ${checks - failures}/${checks} checks passed`);
if (failures) process.exit(1);
