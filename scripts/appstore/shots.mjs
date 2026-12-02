// App Store screenshots of the live site, as the iOS app shows it.
//
// The app is a wrapper around https://melorimusic.org, so these are real app
// screens: the same pages, with the app's user agent ("MeloriApp") so anything
// the site hides inside the app stays hidden here too.
//
// Sizes (App Store Connect, 2026):
//   iPhone 6.9"  1320 x 2868  (440 x 956 CSS px at 3x)
//   iPad 13"     2064 x 2752  (1032 x 1376 CSS px at 2x)
// JPEG, so there is never an alpha channel (Apple rejects transparency).
//
// Run by .github/workflows/appstore-screenshots.yml. Output: appstore/screenshots/
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE_URL || "https://melorimusic.org";
const OUT = "appstore/screenshots";

const DEVICES = [
  {
    name: "iphone-6.9",
    viewport: { width: 440, height: 956 },
    scale: 3,
    ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MeloriApp",
    mobile: true,
  },
  {
    name: "ipad-13",
    viewport: { width: 1032, height: 1376 },
    scale: 2,
    ua: "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MeloriApp",
    mobile: true,
  },
];

// Order = order in the App Store listing.
const SHOTS = [
  { name: "01-home", path: "/" },
  { name: "02-inside-melori", path: "/", anchor: "#inside" },
  { name: "03-new-this-week", path: "/", anchor: "[data-testid=door-this-week]" },
  { name: "04-books", path: "/books" },
  { name: "05-radio", path: "/shows" },
  { name: "06-cinema", path: "/cinema" },
  { name: "07-live-rooms", path: "/spaces" },
  { name: "08-creator-page", path: "/artists/karl-ray" },
];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
let failures = 0;
for (const d of DEVICES) {
  const ctx = await browser.newContext({
    viewport: d.viewport,
    deviceScaleFactor: d.scale,
    userAgent: d.ua,
    isMobile: d.mobile,
    hasTouch: true,
    colorScheme: "dark",
  });
  for (const s of SHOTS) {
    const page = await ctx.newPage();
    const file = `${OUT}/${d.name}-${s.name}.jpg`;
    try {
      await page.goto(BASE + s.path, { waitUntil: "networkidle", timeout: 60000 });
      // Let lazy images and fonts settle.
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 600) {
          window.scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 120));
        }
        window.scrollTo(0, 0);
      });
      if (s.anchor) {
        await page.locator(s.anchor).first().evaluate((el) => {
          const y = el.getBoundingClientRect().top + window.scrollY - 16;
          window.scrollTo(0, Math.max(0, y));
        });
      }
      // The floating "Tap for music" toggle sits over the content; leave it
      // out of store images (it's an opt-in control, not a screen).
      await page.evaluate(() => {
        for (const b of document.querySelectorAll("button")) {
          if (/tap for music|music off|music on/i.test(b.textContent || "")) b.style.display = "none";
        }
      });
      await page.waitForLoadState("networkidle").catch(() => {});
      await page.waitForTimeout(1500);
      await page.screenshot({ path: file, type: "jpeg", quality: 92 });
      console.log("ok  ", file);
    } catch (err) {
      failures++;
      console.error("FAIL", file, String(err).slice(0, 300));
    }
    await page.close();
  }
  await ctx.close();
}
await browser.close();
if (failures) process.exit(1);
