"use client";

// Browser side of ♪ likes. A catalog page renders ~100 cards; asking the
// server once per card would be ~100 requests. Instead every button
// subscribes to its key, and keys that arrive within a short window are
// fetched together in one GET. State lives in one module-level store so two
// cards for the same item (e.g. the "Most liked" row and the grid) stay in
// step when either is tapped.

import { authFetch, authHeaders } from "@/lib/authClient";
import { MAX_LIKE_KEYS } from "@/lib/musicLikes";

export interface LikeState {
  count: number;
  liked: boolean;
  loaded: boolean;
}

const EMPTY: LikeState = { count: 0, liked: false, loaded: false };
const store = new Map<string, LikeState>();
const listeners = new Map<string, Set<() => void>>();
const pending = new Set<string>();
// Bumped on every tap, so a counts load that started before the tap can
// tell its answer is stale and must not overwrite the tap's result.
const versions = new Map<string, number>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function emit(key: string) {
  listeners.get(key)?.forEach((fn) => fn());
}

function set(key: string, next: LikeState) {
  store.set(key, next);
  emit(key);
}

export function getLikeState(key: string): LikeState {
  return store.get(key) ?? EMPTY;
}

export function subscribeLike(key: string, fn: () => void): () => void {
  let set_ = listeners.get(key);
  if (!set_) {
    set_ = new Set();
    listeners.set(key, set_);
  }
  set_.add(fn);
  if (!store.get(key)?.loaded) queueLoad(key);
  return () => {
    set_!.delete(fn);
  };
}

function queueLoad(key: string) {
  pending.add(key);
  if (flushTimer) return;
  flushTimer = setTimeout(flush, 40);
}

async function flush() {
  flushTimer = null;
  const keys = Array.from(pending);
  pending.clear();
  for (let i = 0; i < keys.length; i += MAX_LIKE_KEYS) {
    const batch = keys.slice(i, i + MAX_LIKE_KEYS);
    const startedAt = new Map(batch.map((k) => [k, versions.get(k) ?? 0]));
    try {
      const res = await fetch(
        `/api/music/likes?keys=${encodeURIComponent(batch.join(","))}`,
        { headers: await authHeaders(), cache: "no-store" },
      );
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { counts?: Record<string, number>; liked?: string[] };
      const liked = new Set(data.liked ?? []);
      for (const k of batch) {
        if ((versions.get(k) ?? 0) !== startedAt.get(k)) continue; // tapped meanwhile
        set(k, { count: data.counts?.[k] ?? 0, liked: liked.has(k), loaded: true });
      }
    } catch {
      // Leave them unloaded: the button still shows ♪ and a tap still works.
    }
  }
}

export type ToggleResult = "ok" | "signin" | "error";

/** Toggles the member's like, optimistically. Returns "signin" when the
 *  visitor isn't signed in, so the button can send them to sign in. */
export async function toggleMusicLike(key: string): Promise<ToggleResult> {
  const before = getLikeState(key);
  const version = (versions.get(key) ?? 0) + 1;
  versions.set(key, version);
  const optimistic: LikeState = {
    liked: !before.liked,
    count: Math.max(0, before.count + (before.liked ? -1 : 1)),
    loaded: true,
  };
  set(key, optimistic);

  try {
    const res = await authFetch("/api/music/likes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key }),
    });
    const stale = versions.get(key) !== version; // a later tap owns the state
    if (res.status === 401) {
      if (!stale) set(key, before);
      return "signin";
    }
    if (!res.ok) throw new Error(String(res.status));
    const data = (await res.json()) as { liked: boolean; count: number };
    if (!stale) set(key, { liked: data.liked, count: data.count, loaded: true });
    return "ok";
  } catch {
    if (versions.get(key) === version) set(key, before);
    return "error";
  }
}
