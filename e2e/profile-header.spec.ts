// e2e/profile-header.spec.ts
//
// A member's page on a phone (Karl, 22 Dec 2026): the bio used to share one row
// with the photo and the buttons, which crushed it into a sliver, and the old
// "superfan" plan name still showed under the name. Request-mocked.

import { expect, test } from "@playwright/test";
import { bypassDoor } from "./support/door";

const VIEWER = {
  id: "00000000-0000-4000-8000-000000000301",
  username: "viewer",
  display_name: "Viewer",
  full_name: "Viewer",
  avatar_url: null,
  role: "superfan",
  verified: false,
};
const MEMBER = {
  id: "00000000-0000-4000-8000-000000000302",
  username: "test_member",
  display_name: "Test Member",
  avatar_url: null,
  role: "superfan",
  bio: "Just a human trying to get it right. Overthinker, daydreamer, music lover. If we vibe, we vibe. Based in Chicago.",
  verified: true,
  followers_count: 4,
  following_count: 4,
  social_links: [],
  creative_roles: [],
  page_radio: false,
};
const json = (body: unknown) => ({
  status: 200,
  contentType: "application/json",
  body: JSON.stringify(body),
});

test("member page: full-width bio, buttons below it, no plan name", async ({ page, context, baseURL }) => {
  await bypassDoor(context, baseURL);
  await page.addInitScript((user) => {
    const exp = Math.floor(Date.now() / 1000) + 86400;
    const part = (v: unknown) =>
      btoa(JSON.stringify(v)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
    localStorage.setItem(
      "melori-auth",
      JSON.stringify({
        access_token: [
          part({ alg: "HS256", typ: "JWT" }),
          part({ aud: "authenticated", exp, role: "authenticated", sub: user.id }),
          "sig",
        ].join("."),
        refresh_token: "profile.e2e.refresh",
        expires_at: exp,
        expires_in: 86400,
        token_type: "bearer",
        user: { id: user.id, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, identities: [], created_at: new Date().toISOString() },
      }),
    );
  }, VIEWER);
  await page.route("**/api/**", (r) => r.fulfill(json({ photos: [], videos: [], isOwner: false })));
  await page.route("**/rest/v1/**", (r) => r.fulfill(json([])));
  await page.route("**/rest/v1/profiles*", (r) => r.fulfill(json(VIEWER)));
  await page.route(`**/api/social/profile/${MEMBER.username}`, (r) =>
    r.fulfill(json({ profile: MEMBER, viewer: { isSelf: false, following: true, blocked: false, signedIn: true } })),
  );

  await page.goto(`/social/profile/${MEMBER.username}`, { waitUntil: "domcontentloaded" });
  const bio = page.getByText(MEMBER.bio);
  await expect(bio).toBeVisible();
  const message = page.getByRole("button", { name: "Message Test Member" });
  await expect(message).toBeVisible();
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + test.info().project.name + ".png" });

  await expect(page.getByText(/^superfan$/i)).toHaveCount(0);
  const bioBox = (await bio.boundingBox())!;
  const messageBox = (await message.boundingBox())!;
  expect(bioBox.width).toBeGreaterThan(Math.min(page.viewportSize()!.width * 0.8, 400));
  expect(messageBox.y).toBeGreaterThanOrEqual(bioBox.y + bioBox.height);
  // Compare with the device width: innerWidth grows with the overflow on mobile.
  const screenWidth = page.viewportSize()!.width;
  for (const box of [bioBox, (await page.getByRole("button", { name: "Report and block Test Member" }).boundingBox())!]) {
    expect(box.x + box.width).toBeLessThanOrEqual(screenWidth);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(screenWidth);
});
