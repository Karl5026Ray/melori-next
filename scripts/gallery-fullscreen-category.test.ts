// scripts/gallery-fullscreen-category.test.ts
//
// Karl, 9 Dec 2026: on the photography page a category opened as a panel at the
// bottom of the screen, so people didn't know anything had opened. Categories
// now open on the whole screen with a back arrow to the main page.
//
// Pins the wiring (not just helpers — see tasks/lessons.md):
//   - tapping a category calls openCategory (no inline toggle panel left)
//   - the open category renders as a fixed, full-screen dialog
//   - it has a back arrow wired to backToMain
//   - opening pushes history so the phone's Back button returns to the main page
//   - the lightbox stays above the category view
//
// Run:  npx tsx scripts/gallery-fullscreen-category.test.ts
import fs from "node:fs";
import path from "node:path";

let pass = 0;
let fail = 0;
const check = (cond: unknown, label: string) => {
  if (cond) { pass++; console.log(`  ok    ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}`); }
};
const src = fs.readFileSync(
  path.join(__dirname, "..", "src/app/gallery/[slug]/GalleryViewer.tsx"),
  "utf8",
);

check(/onClick=\{\(\) => openCategory\(group\.key\)\}/.test(src), "category tile opens the full-screen view");
check(!/gallery-category-panel/.test(src) && !/toggleGroup/.test(src), "old below-the-grid panel is gone");
check(/openGroup && \(\s*<div\s+role="dialog"/.test(src), "open category renders as a dialog");
check(/className="fixed inset-0 z-\[75\][^"]*"/.test(src), "category view covers the whole screen, above the bottom tab bar (z-70)");
check(/pt-\[env\(safe-area-inset-top,0px\)\]/.test(src), "top bar starts below the phone clock / notch");
check(/pl-\[env\(safe-area-inset-left,0px\)\]/.test(src), "phone on its side: top bar clears the notch on the left");
check(/onClick=\{backToMain\}[\s\S]{0,300}Back to all photos/.test(src), "full-width Back to all photos bar at the bottom");
check(/onClick=\{backToMain\}[\s\S]{0,400}<ArrowLeft/.test(src), "back arrow wired to backToMain");
check(/history\.pushState\(/.test(src) && /addEventListener\("popstate"/.test(src), "phone Back button returns to the main page");
check(/history\.back\(\)/.test(src), "on-screen back arrow uses the same history entry");
check(/document\.body\.style\.overflow = "hidden"/.test(src), "page behind doesn't scroll while a category is open");
check(/\}, \[shownKey\]\);/.test(src), "scroll lock follows the category actually on screen");
check(/if \(openKey && !openGroup\) setOpenKey\(null\)/.test(src), "an emptied category closes itself");
const lightboxZ = src.match(/fixed inset-0 z-\[(\d+)\] flex items-center justify-center/);
check(lightboxZ && Number(lightboxZ[1]) > 75, "lightbox opens above the category view");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
