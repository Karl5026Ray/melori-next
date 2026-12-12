// One link for the Melori app on any phone: melorimusic.org/app.
//
// Karl, 2026-10-17: people who only have the website rarely come back, so
// flyers, cards and QR codes point at /app and each phone is sent to its own
// store. The printed code never changes — when Android goes public, flip
// ANDROID_ON_PLAY_STORE and every flyer already out starts landing on Play.

import { PLAY_INSTALL_URL, isAndroidWebUserAgent, isIPhoneUserAgent } from "@/lib/androidBeta";

/** Melori Music's App Store id. Also drives Safari's Smart App Banner. */
export const APP_STORE_ID = "6792791603";

/** Melori Music on the App Store (live; seller Karl Ray). Region-neutral link. */
export const APP_STORE_URL = `https://apps.apple.com/app/id${APP_STORE_ID}`;

/**
 * Opens the App Store straight on Melori's "Write a Review" screen. This is
 * what a "Rate Melori" button should link to (Apple's own guidance for a
 * user-initiated rating); the automatic prompt is src/lib/appReview.ts.
 */
export const APP_STORE_REVIEW_URL = `${APP_STORE_URL}?action=write-review`;

/** The link people share: each phone lands on its own store (see /app). */
export const SHARE_APP_URL = "https://melorimusic.org/app";

/**
 * Android is not on Google Play (Karl, 2026-12-10: "Google Play coming soon").
 * Until it is, Android phones use the website, which installs to the home
 * screen as an app (src/app/manifest.ts). The closed-test beta signup is no
 * longer where Android visitors are sent.
 */
export const ANDROID_ON_PLAY_STORE = false;

/** Where Android phones land until Play is public: the site itself, where the
 *  install strip (AndroidBetaBanner) offers "Add to Home screen". */
export const ANDROID_WEB_PATH = "/";

/** Where /app sends this visitor. Relative paths stay on melorimusic.org. */
export function appLinkTarget(userAgent: string | null | undefined): string {
  if (isIPhoneUserAgent(userAgent)) return APP_STORE_URL;
  if (isAndroidWebUserAgent(userAgent)) {
    return ANDROID_ON_PLAY_STORE ? PLAY_INSTALL_URL : ANDROID_WEB_PATH;
  }
  return "/";
}
