/* eslint-disable no-console */
// scripts/creator-kit.test.ts
//
// Pins the creator kit (Karl, 8 Dec 2026): every new artist gets a QR code and
// a welcome email. The QR must point at the permanent /go/artist/<id> link on
// the production host, never at a page address that can change.
//
// Run:  npx tsx scripts/creator-kit.test.ts

import fs from "node:fs";
import { isPublicPath } from "@/proxy";
import path from "node:path";
import {
  artistQrPng,
  artistShortLink,
  artistQrImageUrl,
  creatorKitUrl,
  creatorWelcomeHtml,
  creatorWelcomeText,
  parseArtistId,
} from "@/lib/creatorKit";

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
const root = path.resolve(__dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

async function main() {
  console.log("links");
  expect("short link is permanent and on production", artistShortLink(38), "https://melorimusic.org/go/artist/38");
  expect("qr image url", artistQrImageUrl(38), "https://melorimusic.org/api/qr/artist/38");
  expect("kit url encodes the slug", creatorKitUrl("j hop"), "https://melorimusic.org/artists/j%20hop/kit");
  expect("id parses", parseArtistId("38"), 38);
  expect("zero rejected", parseArtistId("0"), null);
  expect("junk rejected", parseArtistId("38abc"), null);
  expect("negative rejected", parseArtistId("-3"), null);

  console.log("qr image");
  const png = await artistQrPng(38, 256);
  expect("is a PNG", png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");

  console.log("welcome email");
  const html = creatorWelcomeHtml({ name: "J-Hop <b>", artistId: 38, slug: "user-24bfcbe9" });
  expect("name is escaped", html.includes("J-Hop &lt;b&gt;"), true);
  expect("raw tag never reaches the email", html.includes("<b>"), false);
  expect("embeds the QR image", html.includes('src="https://melorimusic.org/api/qr/artist/38"'), true);
  expect("links the creator kit", html.includes("/artists/user-24bfcbe9/kit"), true);
  const text = creatorWelcomeText({ name: "J-Hop", artistId: 38, slug: "user-24bfcbe9" });
  expect("text has the short link", text.includes("https://melorimusic.org/go/artist/38"), true);

  console.log("wiring");
  expect("QR short link is public (no sign-in door)", isPublicPath("/go/artist/38"), true);
  expect("creator kit page is public", isPublicPath("/artists/j-hop/kit"), true);
  const cron = read("src/app/api/cron/creator-welcome/route.ts");
  expect("cron checks CRON_SECRET", cron.includes("process.env.CRON_SECRET"), true);
  expect("cron stops if the ledger is missing", cron.includes("ledger unavailable"), true);
  expect("cron uses an idempotency key per artist", cron.includes("creator-welcome-${a.id}"), true);
  expect("cron scheduled", JSON.parse(read("vercel.json")).crons.some((c: { path: string }) => c.path === "/api/cron/creator-welcome"), true);
  expect("kit page kept out of search", read("src/app/artists/[slug]/kit/page.tsx").includes("index: false"), true);
  const m = read("supabase/migrations/112_creator_welcome.sql");
  expect("ledger has RLS on", m.includes("enable row level security"), true);
  expect("pending list is computed in SQL (no 1,000-row cap)", cron.includes('rpc("creator_welcome_pending"') && !cron.includes('.from("artists")'), true);
  expect("pending function is service-role only", m.includes("grant execute on function public.creator_welcome_pending(int) to service_role"), true);
  expect("ledger has no client policies", /create policy/i.test(m), false);
  expect("existing pages seeded so they are not emailed", m.includes("is_published = true"), true);

  console.log(`\n${checks - failures}/${checks} checks passed`);
  if (failures > 0) process.exit(1);
}

main();
