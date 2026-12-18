/* eslint-disable no-console */
// scripts/melori-brain.test.ts
//
// Pins Melori Brain (Karl, 2026-12-18): /ask -> POST /api/ask ->
// public.brain_search() (verified facts only) -> brain_log_question(), and the
// review list on /admin/brain. No paid AI anywhere in the path.
//
// Run:  npx tsx scripts/melori-brain.test.ts

import fs from "node:fs";
import path from "node:path";
import { dedupeFacts, safeFactUrl, validateManualFact, validateQuestion } from "@/lib/brain";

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

console.log("validateQuestion");
expect("empty rejected", validateQuestion("").ok, false);
expect("one char rejected", validateQuestion("a").ok, false);
expect("spaces collapsed", (validateQuestion("  who   is  SHADAI ") as { value: string }).value, "who is SHADAI");
expect("201 chars rejected", validateQuestion("x".repeat(201)).ok, false);
expect("links rejected", validateQuestion("see https://spam.example").ok, false);
expect("non-string coerced", validateQuestion(12345).ok, true);

console.log("dedupeFacts");
const dupes = [
  { title: "Ride The Wave", subject: "SHADAI" },
  { title: "ride the wave ", subject: "shadai" },
  { title: "Ride The Wave", subject: "Someone Else" },
  { title: "Divine", subject: "Karl Ray" },
];
expect("same title+subject kept once", dedupeFacts(dupes, 5).length, 3);
expect("max respected", dedupeFacts(dupes, 1).length, 1);

console.log("safeFactUrl");
expect("internal path kept", safeFactUrl("/artists/karl-ray"), "/artists/karl-ray");
expect("protocol-relative refused", safeFactUrl("//evil.example"), null);
expect("absolute refused", safeFactUrl("https://evil.example"), null);
expect("javascript refused", safeFactUrl("javascript:alert(1)"), null);

console.log("validateManualFact");
expect("needs a title", validateManualFact({ body: "x" }).ok, false);
expect("needs a body", validateManualFact({ title: "x" }).ok, false);
expect("unknown kind refused", validateManualFact({ kind: "rumor", title: "t", body: "b" }).ok, false);
expect("outside link refused", validateManualFact({ title: "t", body: "b", url: "https://x.com" }).ok, false);
const good = validateManualFact({ kind: "event", title: "Melori Mondays", body: "Mondays at 7pm Central." });
expect("good fact ok", good.ok, true);
expect("default source", good.ok ? good.value.source_label : null, "Karl Ray, founder");

console.log("wiring");
const root = path.join(__dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
const sql = read("supabase/migrations/119_melori_brain.sql");
expect("/ask is public in proxy", /"\/ask",/.test(read("src/proxy.ts")), true);
expect("RLS on both tables", (sql.match(/enable row level security/g) ?? []).length, 2);
expect("no client policies", /create policy/i.test(sql), false);
expect("search serves verified only", /f\.status = 'verified'/.test(sql), true);
expect("sync never un-hides", /when f\.status = 'hidden' then 'hidden'/.test(sql), true);
expect("admin notes in bios skipped", /\(test\|comp\|placeholder\)/.test(sql), true);
expect("radio shows excluded", /coalesce\(s\.type, ''\) <> 'show'/.test(sql), true);
expect("functions are service-role only", /revoke all on function public\.brain_search/.test(sql), true);
expect("nightly cron scheduled", /cron\.schedule\('brain-nightly-sync'/.test(sql), true);
const askRoute = read("src/app/api/ask/route.ts");
expect("ask route is rate limited", /rateLimit\(`ask:/.test(askRoute), true);
expect("ask route logs questions", /brain_log_question/.test(askRoute), true);
expect("ask route dedupes", /dedupeFacts\(/.test(askRoute), true);
expect("no paid AI in ask route", /openai|anthropic|elevenlabs|ai\/run/i.test(askRoute), false);
expect("admin API is admin-gated", /requireAdmin/.test(read("src/app/api/admin/brain/route.ts")), true);
expect("ask page is not force-dynamic", /force-dynamic/.test(read("src/app/ask/page.tsx")), false);
expect("dashboard links /admin/brain", /href="\/admin\/brain"/.test(read("src/app/admin/dashboard/page.tsx")), true);

console.log(`\nmelori-brain: ${checks - failures}/${checks} checks passed`);
if (failures) process.exit(1);
