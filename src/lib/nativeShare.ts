// src/lib/nativeShare.ts
//
// One way to open the phone's share sheet from anywhere on Melori.
//
// Order of preference:
//   1. The native "Share" Capacitor plugin (@capacitor/share, listed in
//      mobile/package.json). Android's WebView has no navigator.share at all,
//      so inside the Android app this is the only way to reach the system
//      sheet; on iOS it is more reliable than the WebView's own share.
//   2. The Web Share API (Safari and Chrome on phones).
//   3. Nothing: the caller shows its copy-link / X / Facebook fallbacks.
//
// The plugin only exists in native builds made after it was added, so today's
// installed apps fall through to (2)/(3) exactly as before. No web change is
// needed when the new build ships.

import { Capacitor, registerPlugin } from "@capacitor/core";

export type ShareResult = "shared" | "cancelled" | "unavailable";

export type SharePayload = { title: string; text: string; url: string };

type SharePlugin = {
  share(options: { title?: string; text?: string; url?: string; dialogTitle?: string }): Promise<unknown>;
};
const NativeShare = registerPlugin<SharePlugin>("Share");

function nativeShareAvailable(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("Share");
  } catch {
    return false;
  }
}

/** True when shareLink() can open a real share sheet on this device. */
export function canOpenShareSheet(): boolean {
  if (typeof window === "undefined") return false;
  if (nativeShareAvailable()) return true;
  return typeof navigator !== "undefined" && typeof navigator.share === "function";
}

function isCancel(err: unknown): boolean {
  const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err ?? "");
  return /abort|cancel/i.test(msg);
}

export async function shareLink(payload: SharePayload): Promise<ShareResult> {
  if (typeof window === "undefined") return "unavailable";
  if (nativeShareAvailable()) {
    try {
      await NativeShare.share({ ...payload, dialogTitle: payload.title });
      return "shared";
    } catch (err) {
      if (isCancel(err)) return "cancelled";
      // Fall through to the Web Share API.
    }
  }
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share(payload);
      return "shared";
    } catch (err) {
      return isCancel(err) ? "cancelled" : "unavailable";
    }
  }
  return "unavailable";
}
