import { expect, test } from "@playwright/test";

// Signed-out visitors and the tab bar (outside review, 2 Oct 2026).
//
// "Explore" is /music and "Chat" is /social/messages. Both are members-only, and
// a signed-out tap used to land on the bare signup form with no explanation.
// Now Explore lands on the public /listen page and Chat lands on the door with
// one line saying why.

test.use({ viewport: { width: 390, height: 664 } });

test("signed-out /music lands on the public Music page", async ({ page }) => {
  await page.goto("/music");
  // The wall keeps the destination as ?next= (14 Oct 2026) so a member whose
  // cookie was evicted is forwarded straight back to it.
  await expect(page).toHaveURL(/\/listen\?next=%2Fmusic$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "All the music, free to members",
  );
  // Copy only — the catalog must not leak onto the teaser: no track or album
  // links and no play controls. (Not `<audio>`: the app shell keeps one shared,
  // empty <audio> element mounted on every page, so counting it tests nothing.)
  await expect(page.locator('main a[href^="/music/"]')).toHaveCount(0);
  await expect(page.locator("main").getByRole("button", { name: /play/i })).toHaveCount(0);
  // The shared teaser's closing box used to say "People go on camera and on
  // microphone here" on every page, Music and Radio included.
  await expect(page.getByText("The catalog is for members only.")).toBeVisible();
  await expect(page.getByText(/on camera/i)).toHaveCount(0);
});

test("signed-out /search (the tab bar's Explore) lands on the public Music page", async ({ page }) => {
  // Explore opens sitewide search since 27 Nov 2026. Search lists the catalog,
  // so a stranger gets the same teaser /music sends them to.
  await page.goto("/search");
  await expect(page).toHaveURL(/\/listen\?next=%2Fsearch$/);
});

test("signed-out /social/messages explains itself on the door", async ({ page }) => {
  await page.goto("/social/messages");
  await expect(page).toHaveURL(/\/platform\?reason=chat&next=%2Fsocial%2Fmessages$/);
  await expect(page.getByTestId("door-reason")).toHaveText("Sign in to see your messages.");
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
});

test("the door ignores reasons it does not know", async ({ page }) => {
  await page.goto("/platform?reason=%3Cb%3Ehi%3C%2Fb%3E");
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await expect(page.getByTestId("door-reason")).toHaveCount(0);
});

test("tapping Chat in the tab bar while signed out reaches the explained door", async ({ page }) => {
  await page.goto("/listen");
  const chat = page.getByRole("link", { name: "Chat" });
  test.skip((await chat.count()) === 0, "tab bar not shown on this page at this width");
  await chat.first().click();
  await expect(page).toHaveURL(/\/platform\?reason=chat&next=%2Fsocial%2Fmessages$/);
  await expect(page.getByTestId("door-reason")).toBeVisible();
});

// Superseded 2 Dec 2026 (Karl's homepage build list): the door used to put the
// form first with four cards under it, and strangers never found the rest of
// Melori. Now six doors come first and the form sits at the bottom. The intent
// that stays: every door goes to a page on the app origin that works signed
// out. Music points at /music (members' collection, 2 Dec 2026); the proxy
// sends a signed-out visitor on to /listen (covered above). Radio points at
// /social/radio (Karl, 5 Dec 2026: "Radio should be Radio... not the radio
// show" — the free show already plays at the top of the door); the proxy sends
// a signed-out visitor on to the public /radio page.
test("the door shows six doors before the form", async ({ page }) => {
  await page.goto("/platform");
  const doors = page.getByTestId("door-cards").locator("li[data-door] > a:first-child");
  await expect(doors).toHaveCount(6);
  const hrefs = await doors.evaluateAll((els) => els.map((a) => a.getAttribute("href")));
  expect(hrefs).toEqual([
    "https://melorimusic.org/music",
    "https://melorimusic.org/books",
    "https://melorimusic.org/social/radio",
    "https://melorimusic.org/cinema",
    "https://melorimusic.org/gallery/karl-ray-photography-477a15ee",
    "https://melorimusic.org/spaces",
  ]);
  const button = await page.getByRole("button", { name: "Create free account" }).boundingBox();
  const firstDoor = await doors.first().boundingBox();
  expect(button && firstDoor && firstDoor.y < button.y).toBeTruthy();
});

test("a signed-out room link keeps the room for after sign-in", async ({ page }) => {
  const room = "/social/cinema/2b8535f1-f9b0-4faa-86d6-2362aeec64b9";
  await page.goto(room);
  await expect(page).toHaveURL(/\/cinema\?next=/);
  // No session here, so the teaser stays put and both buttons carry the room.
  const carried = `?next=${encodeURIComponent(room)}`;
  await expect(page.getByRole("link", { name: "Already a member? Sign in" })).toHaveAttribute(
    "href",
    `/social/auth${carried}`,
  );
  // The one signup phrase (src/lib/signupCopy.ts), on the button that carries the room.
  await expect(page.locator(`a[href="/register${carried}"]`).first()).toHaveText("Create free account");
});
