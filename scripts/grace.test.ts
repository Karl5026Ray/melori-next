/* eslint-disable no-console */
// scripts/grace.test.ts
//
// Grace's page (/grace): the channel feed is read safely, new dishes are queued
// one per day, and the page, planner and daily job are all reachable.
//
// Run:  npx tsx scripts/grace.test.ts

import { readFileSync } from "node:fs";
import { GRACE_PLANNER_PATH, parseGraceFeed, parseGraceShortsPage, queueDaily } from "@/lib/grace";
import { isPublicPath } from "@/proxy";

let checks = 0;
let failures = 0;
const expect = (cond: boolean, label: string) => {
  checks += 1;
  if (cond) console.log(`  ok    ${label}`);
  else { failures += 1; console.log(`  FAIL  ${label}`); }
};

const entry = (id: string, title: string) =>
  `<entry><yt:videoId>${id}</yt:videoId><title>${title}</title></entry>`;
const feed = parseGraceFeed(
  `<feed><title>Taste &amp; Grace</title>` +
    entry("CCCCCCCCCCC", "Dish #35: Mac &amp; Cheese ($12) | Taste &amp; Grace #Shorts") +
    entry("BBBBBBBBBBB", "Dish #34: Kelewele, Spiced Plantain ($8) | Taste &amp; Grace") +
    entry("AAAAAAAAAAA", "Meet Grace | Trailer") +
    entry("bad id", "Dish #36: Nope ($1)") +
    `</feed>`,
);
expect(feed.map((e) => e.dish).join() === "34,35", "only real dishes, oldest first");
expect(feed[1].title === "Mac & Cheese" && feed[1].price === 12, "title and price are read cleanly");
expect(parseGraceFeed("<html>blocked</html>").length === 0, "a bad feed is an empty list");

const shorts = parseGraceShortsPage(
  `{"entityId":"shorts-shelf-item-DDDDDDDDDDD","accessibilityText":"Dish #34: Rice \\u0026 Peas ($8) | Taste \\u0026 Grace #Shorts, 418 views - play Short","onTap":{}}` +
    `{"entityId":"shorts-shelf-item-EEEEEEEEEEE","accessibilityText":"Behind the scenes, 9 views - play Short"}`,
);
expect(shorts.length === 1 && shorts[0].title === "Rice & Peas" && shorts[0].youtube_id === "DDDDDDDDDDD", "the Shorts page backs up the feed");

const now = new Date("2027-01-20T13:23:00Z");
const ahead = queueDaily(feed, "2027-02-03T12:00:00Z", now).map((e) => e.goes_live_at);
expect(ahead.join() === "2027-02-04T12:00:00.000Z,2027-02-05T12:00:00.000Z", "new dishes go one per day after the last");
const late = queueDaily(feed, "2027-01-05T12:00:00Z", now).map((e) => e.goes_live_at);
expect(late.join() === "2027-01-20T13:23:00.000Z,2027-01-21T13:23:00.000Z", "after a gap they start today, never in the past");

expect(isPublicPath("/grace") && isPublicPath(GRACE_PLANNER_PATH), "page and planner open without an account");
const vercel = JSON.parse(readFileSync("vercel.json", "utf8"));
expect(vercel.crons.some((c: { path: string }) => c.path === "/api/cron/grace-episodes"), "the daily job is scheduled");
expect(readFileSync("next.config.js", "utf8").includes('destination: "/grace-meal-planner.html"'), "the planner is routed");

const html = readFileSync("public/grace-meal-planner.html", "utf8");
expect(!/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket/.test(html), "the planner sends nothing: plans stay on the device");
const script = html.slice(html.lastIndexOf("<script>") + 8, html.lastIndexOf("</script>"));
const { ITEMS, R } = new Function(`${script.slice(0, script.indexOf("\n{\n"))};return {ITEMS,R}`)();
expect(R.every((r: { i: object }) => Object.keys(r.i).every((k) => ITEMS[k])), "every ingredient has a price and allergen entry");

const slow = R.filter((r: { a: string }) => r.a.split("|").includes("slow"));
expect(
  slow.every((r: { s: string[] }) => /Slow cooker: \d+ hours/.test(r.s.join(" "))),
  "every slow cooker dish says its hours (the time filter reads them)",
);

const sql = readFileSync("supabase/migrations/124_grace_episodes.sql", "utf8");
expect(/enable row level security/.test(sql) && !/create policy/.test(sql), "the episode queue is server-side only");

console.log(`\n${checks - failures}/${checks} checks passed`);
if (failures) process.exit(1);
