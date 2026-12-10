// scripts/mm-talent.test.ts
//
// MM Talent (Karl, 9 Dec 2026): creator role badges + The Drop.
// Every member is already approved; a badge only shows what you do; picking
// one opens The Drop. Pins the rules and the wiring.
//
// Run:  npx tsx scripts/mm-talent.test.ts
import fs from "node:fs";
import path from "node:path";
import {
  BADGE_ICON_MIN_AVATAR,
  badgeSize,
  canDrop,
  CREATIVE_ROLES,
  isOwnFlyerPath,
  MAX_ROLES,
  meloriReleasePath,
  normalizeRoles,
  validEventDate,
} from "../src/lib/creativeRoles";

let pass = 0;
let fail = 0;
const check = (cond: unknown, label: string) => {
  if (cond) { pass++; console.log(`  ok    ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}`); }
};
const read = (p: string) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");

console.log("roles");
check(CREATIVE_ROLES.length === 10, "ten roles");
check(MAX_ROLES === 2, "two roles max");
check(JSON.stringify(normalizeRoles(["Singer", "singer", "dj", "model"])) === '["singer","dj"]', "dedupes, lower-cases, caps at two");
check(JSON.stringify(normalizeRoles(["astronaut", 7, "writer"])) === '["writer"]', "drops unknown ids");
check(normalizeRoles("singer") === null, "non-list input is refused, not cleared");
check(JSON.stringify(normalizeRoles([])) === "[]", "empty list clears the badge");
check(canDrop(["producer"]) && !canDrop([]) && !canDrop(null), "only badge holders can drop");

console.log("migration matches the library");
const mig = read("supabase/migrations/113_mm_talent.sql");
const arr = mig.match(/creative_roles <@ array\[([\s\S]*?)\]::text\[\]/);
const migIds = arr ? [...arr[1].matchAll(/'([a-z]+)'/g)].map((m) => m[1]).sort() : [];
check(JSON.stringify(migIds) === JSON.stringify(CREATIVE_ROLES.map((r) => r.id).sort()), "CHECK constraint ids == CREATIVE_ROLES ids");
check(/cardinality\(creative_roles\) <= 2/.test(mig), "DB caps roles at two");
check(/new\.event_date \+ 2/.test(mig), "events expire the day after they happen");
check(/interval '21 days'/.test(mig), "other drops follow the 3-week rule");
const mig114 = read("supabase/migrations/114_talent_drops_api_only_insert.sql");
check(/drop policy if exists talent_drops_insert_badge_holder/.test(mig114), "no direct client inserts: drops only go through the API");

console.log("badge size rule");
check(badgeSize(128) > badgeSize(72), "badge scales with the avatar");
check(BADGE_ICON_MIN_AVATAR === 48, "icon drops out under 48 px");
const badge = read("src/components/social/talent/RoleBadge.tsx");
check(/showIcon = avatarPx >= BADGE_ICON_MIN_AVATAR/.test(badge), "RoleBadge hides the icon below the threshold");
check(/bottom: offset/.test(badge) && /right: offset/.test(badge), "RoleBadge sits bottom-right");

console.log("drop inputs");
check(meloriReleasePath("https://melorimusic.org/albums/relaunch") === "/albums/relaunch", "full Melori album URL -> path");
check(meloriReleasePath("melori.org/listen/abc") === "/listen/abc", "melori.org without scheme");
check(meloriReleasePath("/artists/kaiel-r") === "/artists/kaiel-r", "relative path");
check(meloriReleasePath("https://evil.example/albums/x") === null, "other sites refused");
check(meloriReleasePath("//evil.example/albums/x") === null, "protocol-relative refused");
check(meloriReleasePath("https://melorimusic.org/admin") === null, "non-release Melori paths refused");
const today = new Date("2026-12-09T18:00:00Z");
check(validEventDate("2026-12-20", today) === "2026-12-20", "future date ok");
check(validEventDate("2026-12-08", today) === "2026-12-08", "yesterday (UTC) still ok for evening posts");
check(validEventDate("2026-11-01", today) === null, "past date refused");
check(validEventDate("2026-02-30", today) === null, "impossible date refused");
const uid = "11111111-2222-3333-4444-555555555555";
check(isOwnFlyerPath(`talent-flyers/${uid}/1_flyer.png`, uid), "own flyer path accepted");
check(!isOwnFlyerPath(`talent-flyers/other/1_flyer.png`, uid), "someone else's flyer refused");
check(!isOwnFlyerPath(`talent-flyers/${uid}/../x.png`, uid), "path tricks refused");
check(!isOwnFlyerPath(`https://evil.example/storage/v1/object/public/covers/talent-flyers/${uid}/a.png`, uid), "full URLs refused (server builds the URL)");

console.log("wiring");
const drops = read("src/app/api/social/talent/drops/route.ts");
check(/canDrop\(profile\?\.creative_roles\)/.test(drops), "POST /drops checks the badge");
check(/from\("social_videos"\)[\s\S]*source: "youtube"/.test(drops), "video drops also land in Melori Mirror");
check(/isOwnFlyerPath\(b\.flyer_path, userId\)/.test(drops), "event drops only take the poster's own flyer path");
check(/getPublicUrl\(b\.flyer_path\)/.test(drops) && /moderateTextAndImage\(text, flyerUrl\)/.test(drops), "flyer URL is built server-side and that URL is moderated");
const roles = read("src/app/api/social/talent/roles/route.ts");
check(/normalizeRoles\(/.test(roles) && /creative_roles: roles/.test(roles), "PUT /roles saves normalized roles");
check(!/approv|pending|review/i.test(roles.replace(/^\/\/.*$/gm, "")), "no approval step in the roles API");
const claim = read("src/app/social/talent/claim/page.tsx");
check(/method: "PUT"/.test(claim) && /\/api\/social\/talent\/roles/.test(claim), "claim page saves through /roles");
check(/RoleBadge roles=\{picked\}/.test(claim), "claim page previews the badge on your picture");
check(/save\(\[\]\)/.test(claim), "Remove my badge actually saves an empty list");
const profRoute = read("src/app/api/social/profile/[username]/route.ts");
check(/creative_roles/.test(profRoute), "profile API returns creative_roles");
const prof = read("src/app/social/profile/[username]/page.tsx");
check(/<RoleBadge roles=\{profile\.creative_roles\}/.test(prof), "profile page shows the badge");
check(/href="\/social\/talent\/claim"/.test(prof), "your own empty corner links to the claim flow");
const nav = read("src/components/nav/navContexts.ts");
check(/href: "\/social\/talent"/.test(nav), "MM Talent in the Community rail");
const socialNav = read("src/lib/socialNav.ts");
const group = socialNav.slice(socialNav.indexOf("SOCIAL_NAV_ITEMS"), socialNav.indexOf("];", socialNav.indexOf("SOCIAL_NAV_ITEMS")));
check(!/talent/.test(group), "four-item Social group untouched (phone layout)");
check(/TALENT_NAV_ITEM/.test(read("src/components/social/layout/Sidebar.tsx")), "MM Talent in the desktop sidebar");

const tab = read("src/components/MobileTabBar.tsx");
check(/user\s*\?\s*\{\s*label: TALENT_NAV_ITEM\.label,\s*href: TALENT_NAV_ITEM\.href/.test(tab), "M menu: members get MM Talent where Artists was");
check(/:\s*\{\s*label: "Artists",\s*href: "\/artists"/.test(tab), "M menu: signed-out visitors keep the public Artists directory");
const hub = read("src/app/social/talent/page.tsx");
check(/fetch\("\/api\/artists"\)/.test(hub) && /<ArtistCard key=\{a\.id\} artist=\{a\} \/>/.test(hub), "artists listed at the bottom of MM Talent");
check(/href="\/artists"/.test(hub), "MM Talent links to all artists");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
