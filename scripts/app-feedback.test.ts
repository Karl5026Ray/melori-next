/* eslint-disable no-console */
// scripts/app-feedback.test.ts
//
// Pins Share & Feedback (Karl, 2026-12-03): the /share page, the native share
// sheet and the store rating prompt. The comments box, its API and Admin >
// Feedback are pinned by scripts/feedback.test.ts.
//
// Several of these are store-policy rules, not taste, so they are pinned here:
//   • Apple 5.6.1 — no custom in-app rating prompt. Only the system API, plus
//     a plain "Rate Melori" link to the App Store review page.
//   • Google Play — no review gating (asking "do you like it?" first and only
//     prompting happy users).
//
// Run:  npx tsx scripts/app-feedback.test.ts

import fs from "node:fs";
import path from "node:path";
import {
  MIN_ACTIVE_DAYS,
  REVIEW_COOLDOWN_DAYS,
  dayKey,
  parseReviewState,
  shouldRequestReview,
  withActiveDay,
} from "@/lib/appReview";
import { APP_STORE_REVIEW_URL, APP_STORE_URL, SHARE_APP_URL } from "@/lib/appLinks";
import { getNavContext } from "@/components/nav/navContexts";
import { isPublicPath } from "@/proxy";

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

const root = path.resolve(__dirname, "..");
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");
const DAY = 24 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------
console.log("\nRating prompt policy");

const now = new Date(2026, 11, 3, 12).getTime();
const threeDays = [0, 1, 2].reduce((s, i) => withActiveDay(s, now - i * DAY), parseReviewState(null));
check("withActiveDay counts each day once", withActiveDay(withActiveDay(parseReviewState(null), now), now).days.length === 1);
check(`needs ${MIN_ACTIVE_DAYS} different days`, !shouldRequestReview(withActiveDay(parseReviewState(null), now), now, "ios"));
check("asks on iOS after enough days", shouldRequestReview(threeDays, now, "ios"));
check("never on the web", !shouldRequestReview(threeDays, now, "web"));
check("not on Android while there's no public Play listing", !shouldRequestReview(threeDays, now, "android", { ios: true, android: false }));
check("on Android once Play is public", shouldRequestReview(threeDays, now, "android", { ios: true, android: true }));
check(
  `waits ${REVIEW_COOLDOWN_DAYS} days after asking`,
  !shouldRequestReview({ ...threeDays, lastAskedAt: now - (REVIEW_COOLDOWN_DAYS - 1) * DAY }, now, "ios") &&
    shouldRequestReview({ ...threeDays, lastAskedAt: now - (REVIEW_COOLDOWN_DAYS + 1) * DAY }, now, "ios"),
);
check("corrupt stored state reads as empty", parseReviewState("{not json").days.length === 0);
check("stored state drops junk days", parseReviewState(JSON.stringify({ days: ["2026-12-01", 7, "bad"], lastAskedAt: "x" })).days.length === 1);
check("dayKey is a local YYYY-MM-DD", dayKey(now) === "2026-12-03");

const review = read("src/lib/appReview.ts");
check("prompt goes through the InAppReview plugin", review.includes('registerPlugin<InAppReviewPlugin>("InAppReview")'));
check("prompt checks the plugin exists first", review.includes('isPluginAvailable("InAppReview")'));
check("records the ask before calling (no double prompts)", review.indexOf("lastAskedAt: now") < review.indexOf("InAppReview.requestReview()"));

// The trigger is a moment, not an answer (no review gating).
const player = read("src/components/player/PlayerProvider.tsx");
const onEnded = player.slice(player.indexOf("const onEnded = () => {"), player.indexOf("const onError = () => {"));
check("a finished song asks for the prompt", onEnded.includes("maybeRequestReview()"));
check("app opens are counted", read("src/components/NativeAppProvider.tsx").includes("recordActiveDay()"));
const form = read("src/components/feedback/FeedbackForm.tsx");
check("the comments form never triggers the store prompt", !form.includes("maybeRequestReview") && !form.includes("requestReview"));
const rate = read("src/components/share/RateMeloriCard.tsx");
check("Rate button is the App Store review link", rate.includes("APP_STORE_REVIEW_URL"));
check("Rate button is shown regardless of score", !/rating\s*(>=|>|<=|<|===|==)/.test(rate) && !rate.includes("appFeedback"));
check("App Store review URL opens Write a Review", APP_STORE_REVIEW_URL === `${APP_STORE_URL}?action=write-review`);

// ---------------------------------------------------------------------------
console.log("\nSharing");

check("shared link is the one /app link", SHARE_APP_URL === "https://melorimusic.org/app");
const share = read("src/lib/nativeShare.ts");
check("prefers the native Share plugin", share.includes('registerPlugin<SharePlugin>("Share")') && share.includes('isPluginAvailable("Share")'));
check("falls back to the Web Share API", share.includes("navigator.share(payload)"));
const shareButton = read("src/components/ShareButton.tsx");
check("site ShareButton uses the shared helper", shareButton.includes("shareLink(") && shareButton.includes("canOpenShareSheet()"));
check("ShareAppCard shares SHARE_APP_URL", read("src/components/share/ShareAppCard.tsx").includes("url: SHARE_APP_URL"));

const mobilePkg = JSON.parse(read("mobile/package.json")) as { dependencies: Record<string, string> };
check("native build includes @capacitor/share", Boolean(mobilePkg.dependencies["@capacitor/share"]));
check("native build includes the in-app review plugin", Boolean(mobilePkg.dependencies["@capacitor-community/in-app-review"]));

// ---------------------------------------------------------------------------
console.log("\nWiring");

check("/share is public", isPublicPath("/share"));
check("/share sits in the More nav", getNavContext("/share").id === "more" && getNavContext("/share").items.some((i) => i.href === "/share"));
check("M menu links to /share", read("src/components/MobileTabBar.tsx").includes('href="/share"'));
check("footer links to /share", read("src/components/FooterLinks.tsx").includes('href: "/share"'));
const page = read("src/app/share/page.tsx");
check("page renders share, rate and the shared comments form", ["<ShareAppCard />", "<RateMeloriCard />", "<FeedbackForm />"].every((c) => page.includes(c)));
check("page stays static (no force-dynamic, WKWebView no-store)", !page.includes("force-dynamic"));

console.log(`\n${checks - failures}/${checks} checks passed`);
process.exit(failures ? 1 : 0);
