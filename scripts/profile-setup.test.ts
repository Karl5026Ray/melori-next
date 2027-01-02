/* eslint-disable no-console */
// "Your page" (Karl, 20 Oct 2026): first sign-in lands a blank page on its
// owner's profile once, with a brief translucent welcome by name.
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_LANDING,
  OWN_PROFILE_PATH,
  START_PATH,
  WELCOME_FLAG_KEY,
  WELCOME_VISIBLE_MS,
  addPrompt,
  isBlankPage,
  startDestination,
  welcomeName,
  placeholderIdRange,
  profileRoleLabel,
} from "@/lib/profileSetup";
import { safeNextPath } from "@/lib/mediaSetupMarker";

let failures = 0;
function assertEq(name: string, actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) {
    console.log(`  ok   ${name}`);
    return;
  }
  failures += 1;
  console.error(
    `  FAIL ${name}\n         expected ${JSON.stringify(expected)}\n         actual   ${JSON.stringify(actual)}`,
  );
}
const root = path.join(__dirname, "..");
const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8");

console.log("blank page");
assertEq("no photo, no bio is blank", isBlankPage({ avatarUrl: null, bio: "" }), true);
assertEq("whitespace bio is still blank", isBlankPage({ avatarUrl: "", bio: "   " }), true);
assertEq("a photo alone is not blank", isBlankPage({ avatarUrl: "https://x/a.jpg", bio: null }), false);
assertEq("a Google sign-in photo is still blank", isBlankPage({ avatarUrl: "https://lh3.googleusercontent.com/a/x=s96-c", bio: null }), true);
assertEq("a Google photo plus a bio is not blank", isBlankPage({ avatarUrl: "https://lh3.googleusercontent.com/a/x", bio: "Producer" }), false);
assertEq("a bio alone is not blank", isBlankPage({ avatarUrl: null, bio: "Producer" }), false);

console.log("the Add button asks only for what is missing");
assertEq("nothing yet", addPrompt({ avatarUrl: null, bio: "" }), "Add your profile picture and bio here");
assertEq("photo only", addPrompt({ avatarUrl: "https://x/a.jpg", bio: " " }), "Add your bio here");
assertEq("bio only", addPrompt({ avatarUrl: "", bio: "Producer" }), "Add your profile picture here");
assertEq("both there", addPrompt({ avatarUrl: "https://x/a.jpg", bio: "Producer" }), null);

console.log("where sign-in lands");
assertEq("signed out goes to the catalog", startDestination({ signedIn: false, blank: true, introSeen: false }), DEFAULT_LANDING);
assertEq("a blank page goes to its own page", startDestination({ signedIn: true, blank: true, introSeen: false }), OWN_PROFILE_PATH);
assertEq("only once", startDestination({ signedIn: true, blank: true, introSeen: true }), DEFAULT_LANDING);
assertEq("a set-up page goes to the catalog", startDestination({ signedIn: true, blank: false, introSeen: false }), DEFAULT_LANDING);

console.log("a shared link always wins");
assertEq("no next -> /auth/start", safeNextPath(null, START_PATH), START_PATH);
assertEq("real next is kept", safeNextPath("/social/cinema/abc", START_PATH), "/social/cinema/abc");
assertEq("hostile next falls back to /auth/start", safeNextPath("//evil.example", START_PATH), START_PATH);
assertEq("backslash next falls back to /auth/start", safeNextPath("/\\evil.example", START_PATH), START_PATH);

console.log("welcome");
assertEq("greets by display name", welcomeName({ display_name: "Taliyah Jones", username: "tj" }), "Taliyah Jones");
assertEq("falls back to a real username", welcomeName({ display_name: " ", username: "LonnieP" }), "LonnieP");
assertEq("never shows an auto username", welcomeName({ display_name: null, username: "user_43a30cc3" }), "there");
assertEq("no profile yet", welcomeName(null), "there");
assertEq("brief: a few seconds, not permanent", WELCOME_VISIBLE_MS >= 3000 && WELCOME_VISIBLE_MS <= 10000, true);

console.log("wiring: every sign-in path falls back to /auth/start");
const callback = read("src/app/auth/callback/page.tsx");
const authForm = read("src/components/AuthForm.tsx");
const nativeAuth = read("src/components/NativeAuthListener.tsx");
const register = read("src/app/register/page.tsx");
// The door's form moved into its own component when the homepage was rebuilt (2 Dec 2026).
const door = read("src/components/door/DoorSignup.tsx");
assertEq("OAuth / email callback", callback.includes("safeNextPath(next, START_PATH)"), true);
assertEq("email/password form", authForm.includes("safeNextPath(next, START_PATH)"), true);
assertEq("native app deep link", nativeAuth.includes('safeNextPath(params.get("next"), START_PATH)'), true);
assertEq("sign-up page", register.includes('safeNextPath(params.get("next"), START_PATH)'), true);
assertEq("door keeps the shared link, else /auth/start", door.includes('get("next"), START_PATH') && !door.includes("AFTER_SIGNUP"), true);
assertEq("no sign-in path hardcodes /music any more", [callback, authForm, nativeAuth].some((s) => /:\s*"\/music"\)/.test(s)), false);
assertEq("/auth/start exists", fs.existsSync(path.join(root, "src/app/auth/start/page.tsx")), true);
const start = read("src/app/auth/start/page.tsx");
const toast = read("src/components/social/profile/WelcomeToPage.tsx");
const profilePage = read("src/app/social/profile/page.tsx");
assertEq("/auth/start sets the one-shot welcome flag", start.includes("sessionStorage.setItem(WELCOME_FLAG_KEY"), true);
assertEq("the welcome clears the flag so it shows once", toast.includes("sessionStorage.removeItem(WELCOME_FLAG_KEY)"), true);
assertEq("the welcome is translucent", /bg-black\/\d+/.test(toast) && toast.includes("backdrop-blur"), true);
assertEq("the welcome fades on its own", toast.includes("WELCOME_VISIBLE_MS"), true);
assertEq("the welcome is on the member's own page", profilePage.includes("<WelcomeToPage"), true);
assertEq("no permanent site-wide strip", read("src/app/layout.tsx").includes("ProfileSetup"), false);
assertEq("flag key is namespaced", WELCOME_FLAG_KEY.startsWith("melori:"), true);


// 2 Dec 2026: Google sign-in in the iPhone app looped back to the door. The
// door under `/` is a static page now, so a SOFT navigation after sign-in can
// reuse its cached payload. Every successful sign-in hand-off must be a full
// page load (src/lib/enterSignedIn.ts).
{
  const doorBits = read("src/components/door/DoorClientBits.tsx");
  const doorForm = read("src/components/door/DoorSignup.tsx");
  for (const [label, src] of [
    ["app deep-link sign-in", nativeAuth],
    ["login form", authForm],
    ["web OAuth / email callback", callback],
    ["door session forward", doorBits],
    ["door sign-up form", doorForm],
  ] as const) {
    assertEq(`${label} enters the app with a full page load`, /enterSignedIn\(/.test(src), true);
  }
  assertEq("app deep-link success no longer soft-navigates", /router\.replace\(safeNextPath\(/.test(nativeAuth), false);
  assertEq("login success no longer soft-navigates", /router\.push\(next\)/.test(authForm), false);
  assertEq("a spent OAuth code is never exchanged twice (cold-start launch URL after the full reload)", /melori:oauth-code:/.test(nativeAuth) && /sessionStorage\.getItem\(seenKey\)/.test(nativeAuth), true);
}

// 13 Dec 2026: Apple/Google sign-ups got @user_c100fab9 handles (Ricardo
// Rivers). Migration 118 gives them real handles; old links still resolve.
{
  assertEq("placeholder handle -> id range", JSON.stringify(placeholderIdRange("user_C100fab9")), JSON.stringify({
    from: "c100fab9-0000-0000-0000-000000000000",
    to: "c100fab9-ffff-ffff-ffff-ffffffffffff",
  }));
  assertEq("real handle has no id range", placeholderIdRange("ricardorivers"), null);
  assertEq("not hex is not a placeholder", placeholderIdRange("user_zzzzzzzz"), null);
  assertEq("Free is not shown as a title", profileRoleLabel("free"), null);
  assertEq("Superfan is not shown as a title", profileRoleLabel("superfan"), null);
  assertEq("Snappd is not shown as a title", profileRoleLabel("Snappd"), null);
  for (const file of [
    "src/components/social/profile/ProfileScroller.tsx",
    "src/components/social/layout/Sidebar.tsx",
    "src/components/social/video/VideoCard.tsx",
  ]) {
    assertEq(`${file} never prints the raw role`, /^\s*\{(profile|user|video\.user\?)\.role\}\s*$|>\{profile\.role\}</m.test(read(file)), false);
  }
  assertEq("artist still shown", profileRoleLabel("artist"), "artist");
  assertEq("missing role shows nothing", profileRoleLabel(null), null);
  const pub = read("src/app/social/profile/[username]/page.tsx");
  const own = read("src/app/social/profile/page.tsx");
  assertEq("no filler bio on member pages", /Independent music advocate/.test(pub + own), false);
  const api = read("src/app/api/social/profile/[username]/route.ts");
  assertEq("profile API resolves old placeholder links", /placeholderIdRange\(/.test(api), true);
  const mig = read("supabase/migrations/118_real_usernames_for_oauth_signups.sql");
  assertEq("sign-up never fails on a handle clash", /exception when unique_violation/.test(mig), true);
}

if (failures > 0) {
  console.error(`\n${failures} failing assertion(s)`);
  process.exit(1);
}
console.log("\nAll profile-setup assertions passed.");
