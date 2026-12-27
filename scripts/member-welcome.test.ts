/* eslint-disable no-console */
// "Welcome home" email (Karl, 27 Dec 2026).
import fs from "node:fs";
import path from "node:path";
import { MEMBER_PAGE_URL, memberGreeting, memberWelcomeHtml, memberWelcomeText } from "@/lib/memberWelcome";

let failures = 0;
function check(name: string, ok: boolean) {
  if (ok) return console.log(`  ok   ${name}`);
  failures += 1;
  console.error(`  FAIL ${name}`);
}
const read = (f: string) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const m = {
  displayName: "<b>Tia</b>",
  username: "tia",
  unsubscribeUrl: "https://melorimusic.org/api/social/notifications/unsubscribe?u=1&t=2",
};
const html = memberWelcomeHtml(m);
const text = memberWelcomeText(m);

check("greets by name", memberGreeting({ displayName: "Tia", username: null }) === "Hi Tia,");
check("no auto username", memberGreeting({ displayName: null, username: "user_be54089c" }) === "Hi,");
check("no 'New User'", memberGreeting({ displayName: "New User", username: "user_be54089c" }) === "Hi,");
check("name is escaped", !html.includes("<b>Tia") && html.includes("&lt;b&gt;Tia"));
check("links to their page", html.includes(MEMBER_PAGE_URL) && text.includes(MEMBER_PAGE_URL));
check("has a way out", html.includes("Turn off Melori emails") && text.includes(m.unsubscribeUrl));
check("carries melori.org", html.includes("https://melori.org") && text.includes("melori.org"));

check("opens the edit window", MEMBER_PAGE_URL.endsWith("/social/profile?edit=1"));
check("says there is more than music", ["Mirror", "Spaces", "Cinema", "Talent"].every((x) => html.includes(x) && text.includes(x)));

const route = read("src/app/api/cron/member-welcome/route.ts");
check("cron is locked", route.includes("provided !== secret"));
check("send is idempotent", route.includes("idempotencyKey"));
check("scheduled", read("vercel.json").includes("/api/cron/member-welcome"));

const sql = read("supabase/migrations/123_member_welcome.sql");
check("respects email opt-out", sql.includes("notifications_email is not false"));
check("existing members are seeded", sql.includes("seeded at launch"));
check("clients cannot call it", sql.includes("from public, anon, authenticated"));

if (failures) {
  console.error(`${failures} failed`);
  process.exit(1);
}
