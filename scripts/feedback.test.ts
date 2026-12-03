/* eslint-disable no-console */
// scripts/feedback.test.ts
//
// Pins in-app feedback + star ratings (Karl, 2026-12-03): /feedback and the
// /karlray "Help us improve" form -> POST /api/feedback -> public.feedback ->
// /admin/feedback. The /karlray form had been failing silently because
// public.feedback was never created in production (migration 006 unapplied);
// migration 109 creates and widens it.
//
// Run:  npx tsx scripts/feedback.test.ts

import fs from "node:fs";
import path from "node:path";
import { feedbackNotifyEmail, stars, summarize, validateFeedback } from "@/lib/feedback";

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
const ok = (b: unknown) => validateFeedback(b).ok;
const val = (b: unknown) => {
  const r = validateFeedback(b);
  return r.ok ? r.value : null;
};

console.log("validateFeedback");
expect("empty body rejected", ok({}), false);
expect("rating alone accepted", ok({ rating: 5 }), true);
expect("comment alone accepted", ok({ comment: "love the radio" }), true);
expect("legacy 'message' accepted", val({ message: "hi there" })?.comment, "hi there");
expect("rating 0 rejected", ok({ rating: 0 }), false);
expect("rating 6 rejected", ok({ rating: 6 }), false);
expect("rating 3.5 rejected", ok({ rating: 3.5 }), false);
expect("rating as string ok", val({ rating: "4" })?.rating, 4);
expect("whitespace comment + no rating rejected", ok({ comment: "   " }), false);
expect("2001 chars rejected", ok({ comment: "x".repeat(2001) }), false);
expect("3 links rejected", ok({ comment: "http://a http://b https://c" }), false);
expect("bad email rejected", ok({ rating: 5, email: "nope" }), false);
expect("disposable email rejected", ok({ rating: 5, email: "a@mailinator.com" }), false);
expect("email lowercased", val({ rating: 5, email: "Karl@Gmail.com" })?.email, "karl@gmail.com");
expect("blank email -> null", val({ rating: 5, email: "  " })?.email, null);
expect("platform android kept", val({ rating: 5, platform: "android" })?.platform, "android");
expect("unknown platform -> web", val({ rating: 5, platform: "windows" })?.platform, "web");
expect("page must be a path", val({ rating: 5, page: "https://evil" })?.page, null);
expect("page path kept", val({ rating: 5, page: "/settings" })?.page, "/settings");
expect("source sanitized", val({ rating: 5, source: "DROP TABLE" })?.source, "feedback_page");
expect("karlray form shape ok", ok({ name: "Ann", email: "ann@gmail.com", comment: "Great site", source: "about_help_us_improve" }), true);

console.log("stars / summarize");
expect("stars(4)", stars(4), "★★★★☆");
expect("stars(null)", stars(null), "No rating");
expect(
  "summary",
  summarize([
    { rating: 5, status: "new" },
    { rating: 4, status: "read" },
    { rating: null, status: "new" },
  ]),
  { total: 3, unread: 2, rated: 2, average: 4.5 },
);
expect("empty summary average", summarize([]).average, null);

console.log("notify email");
const mail = feedbackNotifyEmail({
  rating: 2, comment: "<script>x</script>", name: null, email: null,
  platform: "android", page: "/feedback", source: "feedback_page", username: "pip",
});
expect("subject names sender", mail.subject.includes("@pip"), true);
expect("html escaped", mail.html.includes("<script>"), false);

console.log("wiring");
const root = path.join(__dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
expect("/feedback is public in proxy", /"\/feedback",/.test(read("src/proxy.ts")), true);
expect("migration 109 creates table", /create table if not exists public\.feedback/.test(read("supabase/migrations/109_feedback_ratings.sql")), true);
expect("migration 109 keeps RLS on", /enable row level security/.test(read("supabase/migrations/109_feedback_ratings.sql")), true);
expect("no client policies on feedback", /create policy/i.test(read("supabase/migrations/109_feedback_ratings.sql")), false);
expect("admin API is admin-gated", /requireAdmin/.test(read("src/app/api/admin/feedback/route.ts")), true);
expect("settings links to /feedback", /href="\/feedback/.test(read("src/app/settings/page.tsx")), true);
expect("invite email links feedback", /melorimusic\.org\/feedback/.test(read("src/lib/androidBeta.ts")), true);

console.log(`\nfeedback: ${checks - failures}/${checks} checks passed`);
if (failures) process.exit(1);
