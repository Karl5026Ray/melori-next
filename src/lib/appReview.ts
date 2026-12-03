// src/lib/appReview.ts
//
// The store rating prompt for the Melori app (Apple's SKStoreReviewController,
// Google Play In-App Review) via the native "InAppReview" Capacitor plugin
// (@capacitor-community/in-app-review, listed in mobile/package.json).
//
// RULES (store policy, not taste):
//   • Apple 5.6.1: only the system prompt may ask for a rating inside the app.
//     No custom "Enjoying Melori?" popups. This file only ever calls the
//     system API; the /share page's "Rate Melori" button is a plain link to
//     the App Store review page, which Apple allows.
//   • No review gating (Google Play policy): we never ask "do you like it?"
//     first and only prompt the happy ones. The trigger is a moment, not an
//     answer — a song played all the way through.
//   • Apple shows the prompt at most 3 times a year whatever we call; we hold
//     ourselves to once per REVIEW_COOLDOWN_DAYS and only after the listener
//     has come back on MIN_ACTIVE_DAYS different days.
//   • Android only once Melori is public on Play (ANDROID_ON_PLAY_STORE).
//     In closed testing there is no listing to review.
//
// DORMANT UNTIL THE NEXT NATIVE BUILD: today's App Store build (and the
// Android test build) don't include the plugin, so isPluginAvailable() is
// false and nothing happens. The next build picks it up with no web change.
//
// The decision is pure (shouldRequestReview) so scripts/app-feedback.test.ts
// can pin it; the storage + plugin call is the thin client wrapper below.

import { Capacitor, registerPlugin } from "@capacitor/core";
import { ANDROID_ON_PLAY_STORE } from "@/lib/appLinks";

export const MIN_ACTIVE_DAYS = 3;
export const REVIEW_COOLDOWN_DAYS = 120;
export const REVIEW_STORAGE_KEY = "melori.review.v1";
const MAX_DAYS_KEPT = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export type ReviewState = {
  /** Distinct local days (YYYY-MM-DD) the app was opened, newest last. */
  days: string[];
  /** When we last asked the system to show the prompt (ms), or null. */
  lastAskedAt: number | null;
};

export type ReviewPlatform = "ios" | "android" | "web";

export const EMPTY_REVIEW_STATE: ReviewState = { days: [], lastAskedAt: null };

export function dayKey(now: number): string {
  const d = new Date(now);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

export function parseReviewState(raw: string | null): ReviewState {
  if (!raw) return { ...EMPTY_REVIEW_STATE, days: [] };
  try {
    const v = JSON.parse(raw) as Partial<ReviewState>;
    const days = Array.isArray(v.days)
      ? v.days.filter((d): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d))
      : [];
    const lastAskedAt =
      typeof v.lastAskedAt === "number" && Number.isFinite(v.lastAskedAt) ? v.lastAskedAt : null;
    return { days: days.slice(-MAX_DAYS_KEPT), lastAskedAt };
  } catch {
    return { ...EMPTY_REVIEW_STATE, days: [] };
  }
}

/** Add today to the active days (once per day, capped). */
export function withActiveDay(state: ReviewState, now: number): ReviewState {
  const today = dayKey(now);
  if (state.days.includes(today)) return state;
  return { ...state, days: [...state.days, today].slice(-MAX_DAYS_KEPT) };
}

/**
 * Should we ask the system for the rating prompt right now?
 * `storeListed` is false where there's no public store listing to rate.
 */
export function shouldRequestReview(
  state: ReviewState,
  now: number,
  platform: ReviewPlatform,
  storeListed: { ios: boolean; android: boolean } = { ios: true, android: ANDROID_ON_PLAY_STORE },
): boolean {
  if (platform === "web") return false;
  if (platform === "ios" && !storeListed.ios) return false;
  if (platform === "android" && !storeListed.android) return false;
  if (new Set(state.days).size < MIN_ACTIVE_DAYS) return false;
  if (state.lastAskedAt !== null && now - state.lastAskedAt < REVIEW_COOLDOWN_DAYS * DAY_MS) {
    return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Client wrapper
// ---------------------------------------------------------------------------

type InAppReviewPlugin = { requestReview(): Promise<void> };
const InAppReview = registerPlugin<InAppReviewPlugin>("InAppReview");

function currentPlatform(): ReviewPlatform {
  try {
    if (!Capacitor.isNativePlatform()) return "web";
    const p = Capacitor.getPlatform();
    return p === "ios" || p === "android" ? p : "web";
  } catch {
    return "web";
  }
}

function readState(): ReviewState {
  try {
    return parseReviewState(window.localStorage.getItem(REVIEW_STORAGE_KEY));
  } catch {
    return { ...EMPTY_REVIEW_STATE, days: [] };
  }
}

function writeState(state: ReviewState): void {
  try {
    window.localStorage.setItem(REVIEW_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage blocked: the prompt just never qualifies. Fine.
  }
}

/** Call once per app open. Counts the day toward MIN_ACTIVE_DAYS. */
export function recordActiveDay(): void {
  if (typeof window === "undefined" || currentPlatform() === "web") return;
  writeState(withActiveDay(readState(), Date.now()));
}

/**
 * Ask for the store rating prompt if this is a good moment. Call it at a
 * natural high point (a song finished), never in the middle of a task.
 * Safe to call anywhere: it is a no-op on the web, on builds without the
 * plugin, and inside the cooldown. The system decides whether it shows.
 */
export async function maybeRequestReview(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const platform = currentPlatform();
  if (platform === "web") return false;
  let available = false;
  try {
    available = Capacitor.isPluginAvailable("InAppReview");
  } catch {
    available = false;
  }
  if (!available) return false;

  const now = Date.now();
  const state = withActiveDay(readState(), now);
  if (!shouldRequestReview(state, now, platform)) {
    writeState(state);
    return false;
  }
  // Record the ask before calling, so a slow or failed call can't make us ask
  // again on the very next song.
  writeState({ ...state, lastAskedAt: now });
  try {
    await InAppReview.requestReview();
    return true;
  } catch {
    return false;
  }
}
