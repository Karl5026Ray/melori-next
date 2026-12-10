"use client";

// Radio on a member's page (Karl, 10 Dec 2026).
//
// OWNER: a switch, "Radio on my page" (profiles.page_radio, migration 116).
// VISITOR: when it is on, a bar on the page plays the member's own songs as a
// station. Members with no published songs get Melori Radio (with the Karl Ray
// and Jade host breaks) instead.
//
// STARTING
// Browsers refuse sound until the visitor taps, so scrolling alone can't start
// it. The station starts on the visitor's first TAP anywhere on the page: a
// click, a key press, or a touch that lifted without scrolling. A touch that
// scrolled is ignored, because a play() refused there would spend the player's
// one-time iPhone unlock (PlayerProvider.unlockPlayback) for nothing.
//
// NEVER HIJACK
// If the visitor is already listening to something, nothing starts on its own;
// the bar offers a play button instead. Once the station has started, or the
// visitor turned it off for this page, a later tap does nothing.

import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play, Radio, X } from "lucide-react";
import { authFetch } from "@/lib/authClient";
import { usePlayer, type PlayerTrack } from "@/components/player/PlayerProvider";

const OFF_KEY = (id: string) => `melori.page-radio.off.${id}`;

// The station key for one member's page, so the bar can tell "this page's
// station is on air" from anything else the player is doing.
export function pageRadioKey(profileId: string): string {
  return `profile:${profileId}`;
}

type Station = { tracks: PlayerTrack[]; ownSongs: boolean };

async function loadStation(profileId: string): Promise<Station | null> {
  try {
    const own = await authFetch(`/api/radio/pool?owner=${encodeURIComponent(profileId)}`, {
      cache: "no-store",
    });
    if (own.ok) {
      const data: { tracks?: PlayerTrack[] } = await own.json();
      if (data.tracks?.length) return { tracks: data.tracks, ownSongs: true };
    }
    const all = await authFetch(`/api/radio/pool?mode=all`, { cache: "no-store" });
    if (!all.ok) return null;
    const data: { tracks?: PlayerTrack[] } = await all.json();
    return data.tracks?.length ? { tracks: data.tracks, ownSongs: false } : null;
  } catch {
    return null;
  }
}

function readOff(profileId: string): boolean {
  try {
    return window.sessionStorage.getItem(OFF_KEY(profileId)) === "1";
  } catch {
    return false;
  }
}

function writeOff(profileId: string): void {
  try {
    window.sessionStorage.setItem(OFF_KEY(profileId), "1");
  } catch {
    /* storage blocked: lasts until they leave the page */
  }
}

// ---------------------------------------------------------------- visitor bar

export function ProfileRadioBar({
  profileId,
  displayName,
}: {
  profileId: string;
  displayName: string;
}) {
  const {
    playRadio,
    unlockPlayback,
    togglePlay,
    stopRadio,
    isPlaying,
    radioMode,
    radioStationKey,
    current,
  } = usePlayer();
  const key = pageRadioKey(profileId);
  const [station, setStation] = useState<Station | null>(null);
  const [off, setOff] = useState(false);
  const barRef = useRef<HTMLDivElement | null>(null);
  // Decided once per visit: started already, or turned off.
  const doneRef = useRef(false);
  const stationRef = useRef<Station | null>(null);
  const playingRef = useRef(isPlaying);
  useEffect(() => {
    playingRef.current = isPlaying;
  }, [isPlaying]);

  const onAir = radioMode && radioStationKey === key;

  useEffect(() => {
    let active = true;
    const wasOff = readOff(profileId);
    setOff(wasOff);
    doneRef.current = wasOff;
    void loadStation(profileId).then((s) => {
      if (!active) return;
      stationRef.current = s;
      setStation(s);
    });
    return () => {
      active = false;
    };
  }, [profileId]);

  // Must run synchronously inside the tap: unlockPlayback blesses the shared
  // element before playRadio's async signed-URL fetch.
  const start = useCallback(() => {
    const s = stationRef.current;
    if (!s) return;
    doneRef.current = true;
    unlockPlayback();
    playRadio(s.tracks, { key, hosts: !s.ownSongs });
  }, [key, playRadio, unlockPlayback]);

  // First tap anywhere starts the station.
  useEffect(() => {
    let moved = false;
    const tryStart = (target: EventTarget | null) => {
      if (doneRef.current || !stationRef.current) return;
      // The bar's own buttons handle themselves.
      if (target instanceof Node && barRef.current?.contains(target)) return;
      // Already listening to something else: offer, don't take over.
      if (playingRef.current) {
        doneRef.current = true;
        return;
      }
      start();
    };
    const onTouchStart = () => {
      moved = false;
    };
    const onTouchMove = () => {
      moved = true;
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (!moved) tryStart(e.target);
    };
    const onClick = (e: MouseEvent) => tryStart(e.target);
    const onKey = (e: KeyboardEvent) => {
      if (!e.repeat) tryStart(e.target);
    };
    document.addEventListener("touchstart", onTouchStart, { capture: true, passive: true });
    document.addEventListener("touchmove", onTouchMove, { capture: true, passive: true });
    document.addEventListener("touchend", onTouchEnd, { capture: true });
    document.addEventListener("click", onClick, { capture: true });
    document.addEventListener("keydown", onKey, { capture: true });
    return () => {
      document.removeEventListener("touchstart", onTouchStart, { capture: true });
      document.removeEventListener("touchmove", onTouchMove, { capture: true });
      document.removeEventListener("touchend", onTouchEnd, { capture: true });
      document.removeEventListener("click", onClick, { capture: true });
      document.removeEventListener("keydown", onKey, { capture: true });
    };
  }, [start]);

  if (off || !station) return null;

  const label = station.ownSongs ? `${displayName}'s radio` : "Melori Radio";
  const playingHere = onAir && isPlaying;

  return (
    <div
      ref={barRef}
      className="mb-6 flex items-center gap-3 rounded-2xl border border-melori-border bg-melori-elevated px-4 py-3"
    >
      <button
        type="button"
        aria-label={playingHere ? `Pause ${label}` : `Play ${label}`}
        onClick={() => (onAir ? togglePlay() : start())}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FF7A1A] text-black"
      >
        {playingHere ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 translate-x-px" />}
      </button>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-melori-text">
          <Radio className="h-4 w-4 text-[#FF7A1A]" aria-hidden />
          <span className="truncate">{label}</span>
        </p>
        <p className="truncate text-xs text-melori-muted">
          {onAir && current
            ? `${playingHere ? "Now playing" : "Paused"}: ${current.title}`
            : isPlaying
              ? "Tap play to switch to this station"
              : "Tap anywhere to listen"}
        </p>
      </div>
      <button
        type="button"
        aria-label="Turn off radio on this page"
        onClick={() => {
          doneRef.current = true;
          writeOff(profileId);
          // Stop it even while the first song is still loading, so it can't
          // start after the bar is gone (PlayerProvider drops a load that a
          // newer selection, stopRadio included, has superseded).
          if (onAir) stopRadio();
          setOff(true);
        }}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-melori-muted hover:bg-melori-purple/10"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- owner switch

// `initialOn` comes from the public profile read. Pages that don't have it
// (/social/profile, whose user row comes from AuthProvider's fixed column
// list) pass `username` instead and the switch reads it from the server route.
export function ProfileRadioSwitch({
  profileId,
  initialOn,
  username,
}: {
  profileId: string;
  initialOn?: boolean;
  username?: string;
}) {
  const [on, setOn] = useState(!!initialOn);
  const [ready, setReady] = useState(initialOn !== undefined);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [songCount, setSongCount] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    authFetch(`/api/radio/pool?owner=${encodeURIComponent(profileId)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { tracks?: unknown[] } | null) => {
        if (active) setSongCount(d?.tracks?.length ?? 0);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [profileId]);

  useEffect(() => {
    if (initialOn !== undefined || !username) return;
    let active = true;
    authFetch(`/api/social/profile/${encodeURIComponent(username)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { profile?: { page_radio?: boolean | null } } | null) => {
        if (!active) return;
        setOn(!!d?.profile?.page_radio);
        setReady(true);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [initialOn, username]);

  const flip = async () => {
    const next = !on;
    setOn(next);
    setSaving(true);
    setError(null);
    try {
      const res = await authFetch("/api/social/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ page_radio: next }),
      });
      if (!res.ok) throw new Error("save failed");
    } catch {
      setOn(!next);
      setError("Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  };

  if (!ready) return null;

  const hint = !on
    ? "Off. Visitors to your page hear nothing."
    : songCount === 0
      ? "On. You have no published songs yet, so visitors hear Melori Radio."
      : songCount
        ? `On. Visitors hear your ${songCount === 1 ? "song" : `${songCount} songs`} after their first tap.`
        : "On. Visitors hear your songs after their first tap.";

  return (
    <div className="mb-6 flex items-center gap-3 rounded-2xl border border-melori-border bg-melori-elevated px-4 py-3">
      <Radio className="h-5 w-5 shrink-0 text-[#FF7A1A]" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-melori-text">Radio on my page</p>
        <p className="text-xs text-melori-muted">{error ?? hint}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="Radio on my page"
        disabled={saving}
        onClick={flip}
        className={`relative h-7 w-12 shrink-0 rounded-full transition ${
          on ? "bg-[#FF7A1A]" : "bg-melori-border"
        } ${saving ? "opacity-60" : ""}`}
      >
        <span
          className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${
            on ? "left-[22px]" : "left-0.5"
          }`}
        />
      </button>
    </div>
  );
}
