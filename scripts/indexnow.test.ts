/* eslint-disable no-console */
// scripts/indexnow.test.ts — IndexNow payload, key file and site JSON-LD.
// Run:  npx tsx scripts/indexnow.test.ts

import { readFileSync, existsSync } from "node:fs";
import { INDEXNOW_KEY, buildIndexNowPayload } from "@/lib/indexNow";
import { siteJsonLd } from "@/lib/siteJsonLd";
import { APP_STORE_URL } from "@/lib/appLinks";

let checks = 0;
let failures = 0;
const check = (label: string, cond: boolean) => {
  checks += 1;
  if (cond) console.log(`  ok    ${label}`);
  else {
    failures += 1;
    console.log(`  FAIL  ${label}`);
  }
};

const keyFile = `public/${INDEXNOW_KEY}.txt`;
check("key file exists in public/", existsSync(keyFile));
check("key file holds exactly the key", existsSync(keyFile) && readFileSync(keyFile, "utf8") === INDEXNOW_KEY);
check("key is 32 hex chars", /^[0-9a-f]{32}$/.test(INDEXNOW_KEY));

const p = buildIndexNowPayload([
  "https://melorimusic.org/",
  "https://melorimusic.org/books",
  "https://melorimusic.org/books",
  "https://melori-next-git-x.vercel.app/books",
  "http://melorimusic.org/insecure",
  "not a url",
]);
check("payload built for production URLs", p !== null);
check("only https production URLs, deduplicated", p?.urlList.length === 2);
check("keyLocation points at the key file", p?.keyLocation === `https://melorimusic.org/${INDEXNOW_KEY}.txt`);
check("preview-only list sends nothing", buildIndexNowPayload(["https://x.vercel.app/"]) === null);

const vercel = JSON.parse(readFileSync("vercel.json", "utf8")) as { crons: { path: string }[] };
check("cron is scheduled", vercel.crons.some((c) => c.path === "/api/cron/indexnow"));

const ld = JSON.stringify(siteJsonLd());
check("JSON-LD names the Organization", ld.includes('"@type":"Organization"') && ld.includes('"name":"Melori"'));
check("JSON-LD lists the App Store app", ld.includes(APP_STORE_URL));
check("JSON-LD is mounted in the root layout", readFileSync("src/app/layout.tsx", "utf8").includes("<JsonLd data={siteJsonLd()} />"));

console.log(`\n${checks - failures}/${checks} checks passed`);
process.exit(failures ? 1 : 0);
