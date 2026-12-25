"use client";

import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { registerHrefForCurrentPage } from "@/lib/authReturn";
import { hasSessionCookie } from "@/lib/authStorageKey";
import { authHeaders } from "@/lib/authClient";
import { supabase } from "@/lib/supabase";
import { maybeRequestReview } from "@/lib/appReview";
import { attachLimiter, limiterSupported, type Limiter } from "@/lib/audioLimiter";
import {
  isVoice,
  parseManifest,
  stripVoice,
  withHosts,
  type HostsManifest,
} from "@/lib/radioHosts";

// A PlayerTrack refers to either a row in the legacy `tracks` table (integer
// PK) or a row in `studio_tracks` (UUID PK). We keep `id` typed as the union
// so callers don't have to coerce, and use `sourceType` to route to the
// correct signed-URL endpoint. Legacy is the default because the majority of
// existing callers still use the old table.
// "voice" is a Melori Radio host clip (a station ID or an artist intro) slipped
// into the radio rotation — see src/lib/radioHosts.ts. It plays a static file
// from /public/radio/voice and never touches the stream routes or play counts.
export type TrackSource = "legacy" | "studio" | "voice";

export interface PlayerTrack {
  id: number | string;
  title: string;
  artistName: string | null;
  coverUrl: string | null;
  // Optional — defaults to "legacy" so pre-existing callers keep working.
  sourceType?: TrackSource;
  // Optional extras carried by radio pool rows (RadioTrack). Declaring them
  // here lets a RadioTrack be queued directly and lets the OS media session
  // publish an album name.
  album?: string | null;
  score?: number;
  // Server-fetched lifetime play total. Legacy tracks only — studio uploads
  // have no play_count column, so they leave it undefined and render no count.
  playCount?: number | null;
  // Explicit content flag (migration 105). Drives the "E" badge.
  explicit?: boolean;
  // Voice entries only: the static clip to play (e.g. /radio/voice/id_01.mp3).
  src?: string;
}

// Stable string key used for internal equality checks (e.g. "is this track
// currently loaded?"). Distinguishing by source type prevents a collision
// where a legacy tracks.id=5 would appear equal to a studio_tracks.id whose
// string happens to be "5".
function trackKey(t: { id: number | string; sourceType?: TrackSource }): string {
  return `${t.sourceType ?? "legacy"}:${t.id}`;
}

// Seconds of audible listening before a play is counted.
const PLAY_COUNT_SECONDS = 20;

// Recover the legacy `tracks.id` from a trackKey, or null when the key belongs
// to a studio track (uuid PK in a different table, no play_count column).
function legacyIdFromKey(key: string): number | null {
  const sep = key.indexOf(":");
  if (key.slice(0, sep) !== "legacy") return null;
  const id = Number(key.slice(sep + 1));
  return Number.isInteger(id) ? id : null;
}

// Resolve the correct signed-URL endpoint for a track based on its source.
function streamUrlFor(t: PlayerTrack): string {
  return t.sourceType === "studio"
    ? `/api/studio/tracks/${t.id}/stream`
    : `/api/tracks/${t.id}/stream`;
}

// Build a radio rotation. `preserveOrder` (saved playlists) returns the list
// untouched. Otherwise: when tracks carry a `score` (the "For You" station) we
// draw without replacement using Efraimidis–Spirakis weighting so higher-scored
// tracks tend to land earlier, but it stays probabilistic so discovery tracks
// still surface. A repair pass then avoids the same artist back-to-back.
function buildRotation(
  pool: PlayerTrack[],
  preserveOrder: boolean,
): PlayerTrack[] {
  // Host clips are re-inserted by the caller after every shuffle, never shuffled.
  pool = stripVoice(pool);
  if (preserveOrder) return [...pool];
  const hasScores = pool.some((t) => typeof t.score === "number" && t.score > 0);
  let arr: PlayerTrack[];
  if (hasScores) {
    arr = [...pool]
      .map((t) => {
        const w = Math.max(0.01, (t.score ?? 0) + 0.5); // floor so score-0 still plays
        return { t, key: Math.pow(Math.random(), 1 / w) };
      })
      .sort((a, b) => b.key - a.key)
      .map((x) => x.t);
  } else {
    arr = [...pool];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  }
  for (let i = 1; i < arr.length; i++) {
    if (arr[i].artistName && arr[i].artistName === arr[i - 1].artistName) {
      let k = i + 1;
      while (k < arr.length && arr[k].artistName === arr[i - 1].artistName) k++;
      if (k < arr.length) [arr[i], arr[k]] = [arr[k], arr[i]];
    }
  }
  return arr;
}

interface PlayerContextValue {
  current: PlayerTrack | null;
  queue: PlayerTrack[];
  index: number;
  isPlaying: boolean;
  isLoading: boolean;
  currentTime: number; // seconds
  duration: number; // seconds
  volume: number; // 0..1
  // Muted mirrors the <audio> element's own `muted` flag. Used by the homepage
  // hero, which starts playback MUTED (the only way browsers allow autoplay)
  // and unmutes on the visitor's first interaction.
  muted: boolean;
  error: string | null;
  // Live play totals returned by the increment RPC, keyed by legacy track id.
  // A track missing from here just hasn't been counted in this session — the
  // UI falls back to the value it fetched from the server.
  playCounts: Record<number, number>;
  hasNext: boolean;
  hasPrev: boolean;
  // Radio mode: the shared player is fed the whole shuffled catalog and
  // auto-reshuffles forever, so "Radio" is just a toggle on the one bar the
  // user already sees — no separate page or second audio engine.
  radioMode: boolean;
  radioLoading: boolean;
  // Identity of the station currently on air ("all", "foryou",
  // "playlist:<id>"). Lets the Radio page tell "this station is already
  // playing" from "the user switched stations", so opening /social/radio while
  // the homepage station plays never restarts or double-starts audio.
  radioStationKey: string | null;
  startRadio: (
    mode?: "all" | "foryou",
    // `clean` leaves explicit tracks out of the rotation (the homepage).
    options?: { muted?: boolean; clean?: boolean },
  ) => void;
  // Put an explicit track list on air (the Radio page's stations and saved
  // playlists). `preserveOrder` keeps a curated playlist in its saved order.
  playRadio: (
    tracks: PlayerTrack[],
    options?: {
      key?: string;
      preserveOrder?: boolean;
      keepMuted?: boolean;
      // Let Karl Ray and Jade talk between records (intros + station IDs).
      hosts?: boolean;
    },
  ) => void;
  reshuffleRadio: () => void;
  stopRadio: () => void;
  playQueue: (tracks: PlayerTrack[], startIndex: number) => void;
  togglePlay: () => void;
  // Start real, audible playback of `current` — unlocks, guarantees the element
  // is on the track's signed URL (never the silent unlock clip), unmutes and
  // plays. Never pauses, so it is safe to call from a bare first-interaction
  // handler without testing `isPlaying`.
  playAudible: () => void;
  // Halt playback without toggling — used when entering a live room so
  // background music never fights the room's own audio.
  pause: () => void;
  next: () => void;
  prev: () => void;
  seek: (fraction: number) => void;
  setVolume: (v: number) => void;
  setMuted: (m: boolean) => void;
  // Prime the shared <audio> element for programmatic playback within a real
  // user gesture (iOS autoplay-policy unlock). Safe to call repeatedly — only
  // the first call per session does any work.
  unlockPlayback: () => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

const LAST_TRACK_KEY = "melori:lastTrack";
const VOLUME_KEY = "melori:volume:v2";
const DEFAULT_VOLUME = 0.4;

// A 1-sample, digitally-silent WAV used to "unlock" the shared <audio> element
// inside a real user gesture. iOS Safari (and, increasingly, Chrome) only grant
// an element permission for later PROGRAMMATIC playback once play() has been
// invoked on it from within a user gesture. Our real load path awaits a signed
// URL before play(), which loses the transient activation — so the first gesture
// primes the element with this clip synchronously, blessing it for the session.
//
// The clip MUST be handed to the element as a `blob:` URL, not a `data:` URI.
// Our enforced CSP (next.config.js) is `media-src 'self' blob: https:` — it has
// no `data:` source, so a data: URI is refused before the element ever loads it.
// Blink reports that refusal as `MEDIA_ELEMENT_ERROR: Media load rejected by URL
// safety check` with code 4 (MEDIA_ERR_SRC_NOT_SUPPORTED), which read like a
// broken audio file and made every track look like a format failure. `blob:` is
// already allow-listed, so the unlock works without weakening the policy.
let _silentClipUrl: string | null = null;
function getSilentClipUrl(): string {
  if (_silentClipUrl) return _silentClipUrl;
  // Minimal PCM WAV: mono, 8kHz, 8-bit, one silent sample (0x80 = midpoint).
  const bytes = new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 0x25, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45,
    0x66, 0x6d, 0x74, 0x20, 0x10, 0x00, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00,
    0x40, 0x1f, 0x00, 0x00, 0x40, 0x1f, 0x00, 0x00, 0x01, 0x00, 0x08, 0x00,
    0x64, 0x61, 0x74, 0x61, 0x01, 0x00, 0x00, 0x00, 0x80,
  ]);
  _silentClipUrl = URL.createObjectURL(
    new Blob([bytes], { type: "audio/wav" }),
  );
  return _silentClipUrl;
}

export function usePlayer(): PlayerContextValue {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("usePlayer must be used within a PlayerProvider");
  return ctx;
}

export default function PlayerProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  // Loudness limiter (src/lib/audioLimiter.ts). `limiterOkRef` is decided once,
  // when the element is created; the graph itself is built on the first user
  // gesture. While a limiter is attached the element stays at volume 1 and the
  // listener's volume lives on limiterRef.current.volume.
  const limiterOkRef = useRef(false);
  const limiterRef = useRef<Limiter | null>(null);
  // Mirrors `volume` for code that runs outside React's render (the element's
  // event handlers and the gesture path).
  const volumeRef = useRef(DEFAULT_VOLUME);
  // Tracks which track's signed URL is currently loaded into the <audio>.
  // Key of the track whose signed URL is loaded into the <audio>. Uses the
  // composite trackKey() so legacy and studio ids never collide.
  const loadedIdRef = useRef<string | null>(null);
  // Holds the latest auto-advance behavior for the (once-bound) "ended" event.
  const advanceRef = useRef<() => void>(() => {});
  // Bumped on every deliberate selection (playQueue, playRadio, stopRadio). The
  // end-of-song radio hand-off reads it before and after its pool fetch, so a
  // song the listener picks while that fetch is in flight is never replaced.
  const selectionGenRef = useRef(0);
  // True while playback is halted by an explicit user pause. Guards against a
  // late "ended" event (e.g. pausing right at the tail) silently auto-advancing.
  const userPausedRef = useRef(false);
  // Consecutive unplayable tracks skipped on the radio. Bounded by the queue
  // length so an entirely dead pool surfaces an error instead of spinning.
  const deadSkipsRef = useRef(0);
  const queueLengthRef = useRef(0);
  // True once the element has been unlocked by a user-gesture play() (see
  // getSilentClipUrl). Guards the one-time silent prime.
  const unlockedRef = useRef(false);
  // The exact `audio.src` of the real track currently loaded, or null when the
  // element holds anything else (nothing yet, or the silent unlock clip).
  //
  // Every state-driving listener below gates on this. A boolean "we are priming
  // right now" flag can't do the job: the unlock clip's failure rejects the
  // play() promise AND fires `error`, in an order the spec doesn't pin down, so
  // whichever handler cleared the flag first let the other one through — which
  // is how a silent 45-byte clip was able to publish "This track's audio format
  // isn't supported" over a perfectly good track. Comparing against the src we
  // actually assigned is order-independent: an event either belongs to the real
  // track or it is ignored, so nothing but real audio can ever move the UI.
  const realSrcRef = useRef<string | null>(null);
  // True once the <audio> element's event listeners have been wired.
  const wiredRef = useRef(false);
  // trackKeys already credited with a play. Cleared by loadAndPlay, i.e. on
  // every genuine (re)load of a track, so a fresh listen counts again while
  // seeking, pausing/resuming and re-renders within one listen do not.
  const countedRef = useRef<Set<string>>(new Set());

  const router = useRouter();
  const [current, setCurrent] = useState<PlayerTrack | null>(null);
  const [queue, setQueue] = useState<PlayerTrack[]>([]);
  const [index, setIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(DEFAULT_VOLUME);
  const [muted, setMutedState] = useState(false);
  // Mirror `muted` into a ref so loadAndPlay can apply it synchronously before
  // calling audio.play() (state updates lag a render behind).
  const mutedRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [playCounts, setPlayCounts] = useState<Record<number, number>>({});
  const [radioMode, setRadioMode] = useState(false);
  const [radioLoading, setRadioLoading] = useState(false);
  const [radioStationKey, setRadioStationKey] = useState<string | null>(null);
  // Mirror radioMode into a ref so the (stable) auto-advance handler can read
  // the latest value without being torn down/rebound on every toggle.
  const radioModeRef = useRef(false);
  useEffect(() => {
    radioModeRef.current = radioMode;
  }, [radioMode]);
  // Whether the station on air plays in its saved order (playlists) or shuffles.
  const preserveOrderRef = useRef(false);
  // Melori Radio hosts. The manifest is a small static file; it is fetched once
  // and a station only talks when it was put on air with `hosts: true`.
  const hostsRef = useRef<HostsManifest | null>(null);
  const hostsOnRef = useRef(false);
  const hostIdOffsetRef = useRef(0);
  const indexRef = useRef(0);
  useEffect(() => {
    indexRef.current = index;
  }, [index]);
  useEffect(() => {
    let cancelled = false;
    fetch("/radio/hosts.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((raw) => {
        if (cancelled) return;
        const manifest = parseManifest(raw);
        hostsRef.current = manifest;
        // The homepage station can go on air before this file arrives. If a
        // talking station is already playing without hosts, slip them into
        // everything after the current song — the song on air is untouched.
        if (!manifest) return;
        setQueue((q) => {
          if (!hostsOnRef.current || !radioModeRef.current) return q;
          if (q.some((t) => isVoice(t))) return q;
          const at = indexRef.current;
          return [...q.slice(0, at + 1), ...withHosts(q.slice(at + 1), manifest, 0)];
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  // Shuffle (or keep) the station's songs, then slip the hosts back in.
  const rotate = useCallback((tracks: PlayerTrack[]): PlayerTrack[] => {
    const songs = buildRotation(tracks, preserveOrderRef.current);
    if (!hostsOnRef.current) return songs;
    hostIdOffsetRef.current += 1;
    return withHosts(songs, hostsRef.current, hostIdOffsetRef.current);
  }, []);
  useEffect(() => {
    queueLengthRef.current = queue.length;
  }, [queue]);

  // Credit one audible play to a legacy track and publish the new total so the
  // number on screen ticks without a refetch. Fire-and-forget by design: the
  // count is a nice-to-have, so a failed RPC must never interrupt playback.
  const reportPlay = useCallback(async (trackId: number) => {
    try {
      const { data, error: rpcError } = await supabase.rpc(
        "increment_track_play",
        { p_track_id: trackId },
      );
      if (rpcError) throw rpcError;
      // bigint can arrive as a string depending on the serializer.
      const total = Number(data);
      // 0 means the function declined (unpublished or moderated track) — don't
      // paint that over a real total already on screen.
      if (!Number.isFinite(total) || total <= 0) return;
      setPlayCounts((prev) =>
        prev[trackId] === total ? prev : { ...prev, [trackId]: total },
      );
    } catch (err) {
      if (process.env.NODE_ENV !== "production") {
        console.warn("[player] increment_track_play failed:", err);
      }
    }
  }, []);

  // --- single shared <audio> element + event wiring ---
  // Lazily create the element and wire its listeners ON FIRST ACCESS rather than
  // in a mount effect. React runs effects child-before-parent, so a child that
  // autoplays on mount (the homepage hero) would previously call into the player
  // BEFORE this provider's own mount effect had created the element — leaving
  // `audioRef.current` null and silently dropping playback. Creating on demand
  // makes ordering irrelevant: whoever needs the element first creates it.
  const getAudio = useCallback((): HTMLAudioElement | null => {
    if (typeof window === "undefined") return null;
    if (!audioRef.current) {
      const el = new Audio();
      // CORS mode must be set before the first src, or Web Audio would later
      // output silence for that audio. Only where the limiter can run.
      limiterOkRef.current = limiterSupported();
      if (limiterOkRef.current) el.crossOrigin = "anonymous";
      audioRef.current = el;
    }
    const audio = audioRef.current;
    if (wiredRef.current) return audio;
    wiredRef.current = true;

    // Put the element in the document. A detached `new Audio()` plays fine, but
    // it is invisible to `document.querySelector("audio")`, which made it
    // impossible to tell "the UI is faking progress" apart from "real audio is
    // playing but muted" while debugging playback on the live site.
    audio.setAttribute("data-melori-player", "");
    audio.style.display = "none";
    document.body?.appendChild(audio);

    // An event only counts when the element is holding the real track's src —
    // see realSrcRef. Anything else (the silent unlock clip, or a load we have
    // already replaced) must not touch progress, isPlaying, or error state.
    const isRealTrack = () =>
      realSrcRef.current !== null && audio.src === realSrcRef.current;

    // Credit a play once the listener has actually HEARD enough of the track.
    // Deliberately driven by progress rather than by the play click, and
    // guarded so nothing but real listening reaches the database:
    //   * the silent iOS unlock clip is a blob: URL and is never a real track;
    //   * muted / zero-volume playback (the homepage hero autoplays muted)
    //     isn't listening, so it must not inflate a count;
    //   * countedRef makes seeking, pause/resume and re-renders idempotent;
    //   * only legacy `tracks` rows have a play_count column to increment.
    const maybeCountPlay = () => {
      const key = loadedIdRef.current;
      if (!key || countedRef.current.has(key)) return;
      if (audio.src.startsWith("blob:")) return;
      if (audio.muted || volumeRef.current === 0) return;
      const trackId = legacyIdFromKey(key);
      if (trackId === null) return;

      const span = Number.isFinite(audio.duration) ? audio.duration : 0;
      // Short tracks can never reach 20s, so they count at the halfway mark.
      const threshold =
        span > 0 && span < PLAY_COUNT_SECONDS ? span / 2 : PLAY_COUNT_SECONDS;
      if (audio.currentTime < threshold) return;

      countedRef.current.add(key);
      void reportPlay(trackId);
    };

    const onTime = () => {
      if (!isRealTrack()) return;
      maybeCountPlay();
      setCurrentTime(audio.currentTime);
      if (audio.duration && Number.isFinite(audio.duration)) {
        setDuration(audio.duration);
      }
    };
    const onMeta = () => {
      if (!isRealTrack()) return;
      if (audio.duration && Number.isFinite(audio.duration)) {
        setDuration(audio.duration);
      }
    };
    const onPlay = () => {
      // A suspended limiter would play silence: wake it on every play.
      const lim = limiterRef.current;
      if (lim && lim.ctx.state !== "running") void lim.ctx.resume().catch(() => undefined);
      if (!isRealTrack()) return;
      setIsPlaying(true);
    };
    const onPause = () => {
      if (!isRealTrack()) return;
      setIsPlaying(false);
    };
    const onEnded = () => {
      if (!isRealTrack()) return;
      advanceRef.current();
      // A song played all the way through is the "positive moment" for the
      // store rating prompt. No-op on the web, on app builds without the
      // InAppReview plugin, and inside its cooldown (src/lib/appReview.ts).
      void maybeRequestReview();
    };
    const onError = () => {
      if (!isRealTrack()) return;
      const mediaError = audio.error;
      const code = mediaError?.code;
      // MEDIA_ERR_ABORTED (1) fires whenever we swap `audio.src` to load the
      // next track — that's normal churn, not a playback failure, so ignore it.
      // Surfacing it was showing a spurious "Unable to play this track" while
      // the new track loaded and its progress bar moved.
      if (code === 1 /* MEDIA_ERR_ABORTED */) return;

      let message = "Unable to play this track.";
      if (code === 2 /* MEDIA_ERR_NETWORK */) {
        message = "Network error — check your connection and try again.";
      } else if (code === 3 /* MEDIA_ERR_DECODE */) {
        message = "This track couldn't be decoded.";
      } else if (code === 4 /* MEDIA_ERR_SRC_NOT_SUPPORTED */) {
        message = "This track's audio format isn't supported.";
      }
      // Log the src we ASSIGNED, not `currentSrc`. A load rejected before it
      // starts (CSP, bad scheme) leaves `currentSrc` holding the previous
      // track's URL, so the old log blamed whichever URL happened to be stale
      // and sent us hunting for a nonexistent URL allow-list.
      console.error(
        `[player] audio error code=${code ?? "?"} src=${realSrcRef.current ?? "(none)"}: ${
          mediaError?.message ?? "unknown"
        }`,
      );
      setError(message);
      setIsPlaying(false);
      setIsLoading(false);
    };

    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("loadedmetadata", onMeta);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("error", onError);
    return audio;
  }, [reportPlay]);

  // Eagerly create the element on mount too, so a restored track and the volume
  // sync effects have something to talk to even before any user interaction.
  useEffect(() => {
    getAudio();
  }, [getAudio]);

  // Set the listener's volume wherever it lives: on the limiter's gain node when
  // one is attached (the element then stays at 1), else on the element.
  const applyVolume = useCallback((audio: HTMLAudioElement, v: number) => {
    const lim = limiterRef.current;
    if (lim) {
      audio.volume = 1;
      lim.volume.gain.value = v;
    } else {
      audio.volume = v;
    }
  }, []);

  // Build the limiter on the first user gesture and resume it on every one.
  // Called from unlockPlayback, which every gesture-driven play path calls.
  const engageLimiter = useCallback(() => {
    if (!limiterOkRef.current) return;
    if (limiterRef.current) {
      if (limiterRef.current.ctx.state !== "running")
        void limiterRef.current.ctx.resume().catch(() => undefined);
      return;
    }
    const audio = getAudio();
    if (!audio || !limiterOkRef.current) return;
    limiterRef.current = attachLimiter(audio, volumeRef.current);
    // Failed to build: never try again this session; play direct.
    if (!limiterRef.current) {
      limiterOkRef.current = false;
      audio.volume = volumeRef.current;
    }
  }, [getAudio]);

  // Prime the element for programmatic playback from inside a real user gesture.
  // The first gesture of the session plays a 1-sample silent clip, which grants
  // the element session-long permission so our await-then-play load path works
  // on iOS. No-op once unlocked, and never interrupts a track that's already
  // playing.
  const unlockPlayback = useCallback(() => {
    engageLimiter();
    if (unlockedRef.current) return;
    const audio = getAudio();
    if (!audio) return;
    unlockedRef.current = true;
    // Something real is already playing → the element is already blessed.
    if (loadedIdRef.current && !audio.paused) return;
    // The element ALREADY holds the real track (the homepage hero's muted
    // autoplay loaded it, then the browser refused to start it). Unlock by
    // playing that, never by swapping in the clip: overwriting a good signed
    // URL makes the unlock destructive, and every caller then has to remember
    // to put the track back. The hero's callers only did so conditionally, so
    // the 0.000125s clip could be left as the source with nothing to reload it.
    if (realSrcRef.current && audio.src === realSrcRef.current) {
      void audio.play().catch(() => undefined);
      return;
    }
    const restoreMuted = () => {
      audio.muted = mutedRef.current;
    };
    try {
      // Bless UNMUTED playback (the clip is digital silence, so nothing audible)
      // — a muted unlock only permits muted programmatic playback on iOS.
      audio.muted = false;
      audio.src = getSilentClipUrl();
      // The real src is gone; force the next play path to (re)load its track,
      // and stop counting element events until that track is actually loaded.
      loadedIdRef.current = null;
      realSrcRef.current = null;
      const p = audio.play();
      if (p && typeof p.then === "function")
        p.then(restoreMuted).catch(restoreMuted);
      else restoreMuted();
    } catch {
      restoreMuted();
    }
  }, [getAudio, engageLimiter]);

  // --- restore last track + volume from localStorage (paused; no autoplay) ---
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const rawVol = window.localStorage.getItem(VOLUME_KEY);
      if (rawVol != null) {
        const v = Number(rawVol);
        if (Number.isFinite(v)) setVolumeState(Math.max(0, Math.min(1, v)));
      }
      const raw = window.localStorage.getItem(LAST_TRACK_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as {
          current?: PlayerTrack;
          queue?: PlayerTrack[];
          index?: number;
        };
        if (saved?.current) {
          setCurrent(saved.current);
          setQueue(
            saved.queue && saved.queue.length ? saved.queue : [saved.current],
          );
          setIndex(saved.index ?? 0);
          // Intentionally NOT loading/playing — restored paused.
        }
      }
    } catch {
      /* ignore malformed storage */
    }
  }, []);

  // --- keep <audio> muted flag in sync ---
  // Mirrors state → element only. It must NOT write `mutedRef`: every writer
  // (setMuted, startRadio's autoplay branch) already sets ref + element + state
  // synchronously, whereas this effect first runs a beat LATE with the initial
  // `muted === false`. React runs child effects before the parent's, so the
  // homepage hero has already asked for muted autoplay by then — writing the ref
  // here would reset it to false and make loadAndPlay start the track UNMUTED,
  // which browsers refuse without a gesture.
  useEffect(() => {
    if (audioRef.current) audioRef.current.muted = mutedRef.current;
  }, [muted]);

  // --- keep <audio> volume in sync + persist ---
  useEffect(() => {
    volumeRef.current = volume;
    if (audioRef.current) applyVolume(audioRef.current, volume);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(VOLUME_KEY, String(volume));
      } catch {
        /* ignore */
      }
    }
  }, [volume, applyVolume]);

  // --- persist last track / queue / index ---
  useEffect(() => {
    if (typeof window === "undefined" || !current) return;
    // A host clip is not something to resume on the next visit.
    if (isVoice(current)) return;
    try {
      // A radio rotation is the whole catalog; persisting it on every track
      // change would bloat (and can blow) the localStorage quota. Remember only
      // what's on air — radio is re-tuned from the pool on the next visit.
      const payload = radioMode
        ? { current, queue: [current], index: 0 }
        : { current, queue, index };
      window.localStorage.setItem(LAST_TRACK_KEY, JSON.stringify(payload));
    } catch {
      /* ignore */
    }
  }, [current, queue, index, radioMode]);

  const setMuted = useCallback((m: boolean) => {
    mutedRef.current = m;
    if (audioRef.current) audioRef.current.muted = m;
    setMutedState(m);
  }, []);

  const loadAndPlay = useCallback(
    async (track: PlayerTrack, shouldPlay: boolean) => {
      const audio = getAudio();
      if (!audio) return;
      setError(null);
      setIsLoading(true);
      // A genuine load starts a new listen, so the previous one's play-count
      // bookkeeping is spent — replaying a track later counts again.
      countedRef.current.clear();
      // A newer selection made while this load awaits its signed URL (another
      // song, another station, or stopRadio) wins: this one must not start.
      const gen = selectionGenRef.current;
      try {
        if (isVoice(track)) {
          // A host clip is a static file of our own — no signed URL to fetch.
          if (!track.src) throw new Error("voice clip has no src");
          audio.src = track.src;
          realSrcRef.current = audio.src;
          applyVolume(audio, volume);
          audio.muted = mutedRef.current;
          loadedIdRef.current = trackKey(track);
          if (shouldPlay) {
            userPausedRef.current = false;
            await audio.play();
          }
          deadSkipsRef.current = 0;
          return;
        }
        const res = await fetch(streamUrlFor(track), {
          cache: "no-store",
          headers: await authHeaders(),
        });
        // A stranger on a public album page (2026-10-15) gets 401 from the
        // stream route. That is "sign in", not "this track is broken".
        if (res.status === 401) {
          const signIn = new Error("sign in required");
          signIn.name = "SignInRequired";
          throw signIn;
        }
        if (!res.ok) throw new Error("stream request failed");
        const data: { url?: string } = await res.json();
        if (!data.url) throw new Error("no stream url");
        if (selectionGenRef.current !== gen) return;

        audio.src = data.url;
        // Read the src back rather than storing `data.url`: the setter resolves
        // and normalizes the value, and the listeners compare against the
        // getter, so the two must come from the same place to ever match.
        realSrcRef.current = audio.src;
        applyVolume(audio, volume);
        audio.muted = mutedRef.current;
        loadedIdRef.current = trackKey(track);
        if (shouldPlay) {
          userPausedRef.current = false;
          await audio.play();
        }
        deadSkipsRef.current = 0;
      } catch (err) {
        // A blocked autoplay (NotAllowedError) is a browser policy decision, not
        // a broken track — the URL loaded fine and playback works once the user
        // interacts. Don't scare listeners with an error in that case.
        const name = (err as { name?: string } | null)?.name;
        if (name === "NotAllowedError" || name === "AbortError") {
          setIsPlaying(false);
        } else if (name === "SignInRequired") {
          loadedIdRef.current = null;
          setError("Sign in free to listen.");
          setIsPlaying(false);
          // Most pages have nowhere to show that message (the transport bar is
          // members-only), so a stranger's tap on "Play free" did nothing at
          // all. Take them to the free sign-up and bring them back here after.
          // Never from radio, which can start without a tap, and never for a
          // member whose session is only stale.
          if (
            shouldPlay &&
            !radioModeRef.current &&
            selectionGenRef.current === gen &&
            !hasSessionCookie(document.cookie)
          ) {
            router.push(registerHrefForCurrentPage());
          }
        } else if (radioModeRef.current) {
          // The radio must not die on one bad track — roll past it, unless the
          // whole rotation turns out to be unplayable.
          loadedIdRef.current = null;
          deadSkipsRef.current += 1;
          if (deadSkipsRef.current > queueLengthRef.current) {
            deadSkipsRef.current = 0;
            setError("No playable tracks right now.");
            setIsPlaying(false);
          } else {
            advanceRef.current();
          }
        } else {
          console.error("[player] loadAndPlay failed:", err);
          setError("Unable to play this track.");
          setIsPlaying(false);
          loadedIdRef.current = null;
          realSrcRef.current = null;
        }
      } finally {
        setIsLoading(false);
      }
    },
    [volume, applyVolume, router],
  );

  const activateIndex = useCallback(
    (q: PlayerTrack[], i: number, shouldPlay: boolean) => {
      const track = q[i];
      if (!track) return;
      setQueue(q);
      setIndex(i);
      setCurrent(track);
      setCurrentTime(0);
      setDuration(0);
      loadedIdRef.current = null;
      // Stop crediting the outgoing track's events to the incoming one, so the
      // progress bar cannot keep creeping while the new signed URL is in flight.
      realSrcRef.current = null;
      if (shouldPlay) void loadAndPlay(track, true);
    },
    [loadAndPlay],
  );

  // Asking for playback means asking to HEAR it. The homepage hero starts the
  // shared element muted (the only autoplay browsers allow) and that flag
  // outlives the hero — a visitor who left the homepage without interacting
  // would then hit Play on /music and watch the timer run in total silence.
  // Every deliberate "start playing" path clears it.
  const startAudible = useCallback(() => {
    if (mutedRef.current) setMuted(false);
  }, [setMuted]);

  // True when the element is not currently holding the real track's signed URL —
  // it has nothing loaded yet, or it still holds the silent unlock clip. Checking
  // the element's own `src` (not just `loadedIdRef`) is what makes an orphaned
  // clip self-healing: bookkeeping can say "track loaded" while the source is
  // actually the clip, and only the element knows the truth.
  const needsRealSrc = useCallback(
    (audio: HTMLAudioElement, track: PlayerTrack) =>
      loadedIdRef.current !== trackKey(track) ||
      realSrcRef.current === null ||
      audio.src !== realSrcRef.current,
    [],
  );

  const togglePlay = useCallback(() => {
    unlockPlayback();
    const audio = getAudio();
    if (!audio || !current) return;
    // Restored or not-yet-loaded track: fetch a fresh signed URL, then play.
    if (needsRealSrc(audio, current)) {
      startAudible();
      void loadAndPlay(current, true);
      return;
    }
    if (audio.paused) {
      startAudible();
      userPausedRef.current = false;
      void audio.play().catch(() => undefined);
    } else {
      userPausedRef.current = true;
      audio.pause();
    }
  }, [
    current,
    loadAndPlay,
    getAudio,
    unlockPlayback,
    startAudible,
    needsRealSrc,
  ]);

  // "The visitor just asked to HEAR this" — unlock inside the gesture, guarantee
  // the element is on the real track's signed URL, unmute, and play. Unlike
  // togglePlay it can never pause, so a caller that fires on a bare interaction
  // (the hero's first-tap / Tap-for-sound handlers) needs no `isPlaying` test.
  // Those tests were the bug: they gated recovery of the real src on a value read
  // from a stale render closure, so a tap could unlock and then decide not to
  // reload — stranding the silent clip as the source with `ended: true`.
  const playAudible = useCallback(() => {
    const audio = getAudio();
    if (!audio || !current) return;
    // Unmute BEFORE unlocking: iOS grants permission matching the element's
    // muted state at unlock time, so unlocking while muted only buys the right
    // to keep playing silently.
    startAudible();
    unlockPlayback();
    if (needsRealSrc(audio, current)) {
      void loadAndPlay(current, true);
      return;
    }
    userPausedRef.current = false;
    void audio.play().catch(() => undefined);
  }, [
    current,
    getAudio,
    unlockPlayback,
    startAudible,
    loadAndPlay,
    needsRealSrc,
  ]);

  const playQueue = useCallback(
    (tracks: PlayerTrack[], startIndex: number) => {
      const target = tracks[startIndex];
      if (!target) return;
      selectionGenRef.current += 1;
      // This is a direct user gesture — unlock the element so the async
      // fetch-then-play path below is permitted on iOS.
      unlockPlayback();
      startAudible();
      // A deliberate track/queue selection exits radio mode so we don't
      // reshuffle away from what the user just chose.
      setRadioMode(false);
      radioModeRef.current = false;
      setRadioStationKey(null);
      // Clicking the already-active track toggles play/pause. Compare via
      // trackKey so legacy id=5 and studio id="5" never masquerade as each
      // other on mixed lists.
      const targetKey = trackKey(target);
      if (
        current &&
        trackKey(current) === targetKey &&
        loadedIdRef.current === targetKey
      ) {
        setQueue(tracks);
        setIndex(startIndex);
        togglePlay();
        return;
      }
      activateIndex(tracks, startIndex, true);
    },
    [current, activateIndex, togglePlay, unlockPlayback, startAudible],
  );

  // --- Radio mode -----------------------------------------------------------
  // Radio is not a separate engine: it is this player fed a rotation that
  // reshuffles forever. The homepage hero, the bottom/floating bar and the
  // /social/radio page are three views of this one station.

  const playRadio = useCallback(
    (
      tracks: PlayerTrack[],
      options: {
        key?: string;
        preserveOrder?: boolean;
        keepMuted?: boolean;
        hosts?: boolean;
      } = {},
    ) => {
      if (!tracks.length) return;
      selectionGenRef.current += 1;
      const {
        key = null,
        preserveOrder = false,
        keepMuted = false,
        hosts = false,
      } = options;
      // Only the homepage's muted autoplay wants to stay silent; every other
      // caller is a user gesture asking to hear something.
      if (!keepMuted) startAudible();
      preserveOrderRef.current = preserveOrder;
      setRadioMode(true);
      radioModeRef.current = true;
      setRadioStationKey(key);
      hostsOnRef.current = hosts;
      activateIndex(rotate(tracks), 0, true);
    },
    [activateIndex, startAudible, rotate],
  );

  const startRadio = useCallback(
    async (
      mode: "all" | "foryou" = "all",
      options: { muted?: boolean; clean?: boolean; handoff?: boolean } = {},
    ) => {
      // A hand-off (a library song just ended) yields to anything the listener
      // picks while the pool loads.
      const gen = selectionGenRef.current;
      if (options.muted) {
        // Homepage autoplay — NOT a user gesture, so deliberately do not spend
        // the one-shot unlock here: play() would be rejected while unlockedRef
        // flipped to true, leaving the element permanently "unlocked" but still
        // blocked. The hero's first-interaction handler does the real unlock.
        // Force muted BEFORE the async load so audio.play() is autoplay-eligible
        // when it finally runs, and go through getAudio() because this runs from
        // the hero's mount effect, i.e. before the provider's own mount effect.
        mutedRef.current = true;
        const audio = getAudio();
        if (audio) audio.muted = true;
        setMutedState(true);
      } else {
        // Turning on radio is a user gesture; bless the element before the async
        // pool fetch so the first shuffled track can actually play on iOS.
        unlockPlayback();
      }
      setRadioLoading(true);
      setError(null);
      try {
        const cleanParam = options.clean ? "&clean=1" : "";
        const res = await fetch(`/api/radio/pool?mode=${mode}${cleanParam}`, {
          cache: "no-store",
          headers: await authHeaders(),
        });
        if (!res.ok) throw new Error("pool request failed");
        const data: { tracks?: PlayerTrack[] } = await res.json();
        if (options.handoff && selectionGenRef.current !== gen) return;
        const pool = (data.tracks ?? []).map<PlayerTrack>((t) => ({
          ...t,
          sourceType: t.sourceType ?? "legacy",
        }));
        if (!pool.length) {
          if (options.handoff) {
            if (selectionGenRef.current === gen) setIsPlaying(false);
            return;
          }
          setError("No tracks available for radio right now.");
          return;
        }
        playRadio(pool, { key: mode, keepMuted: options.muted, hosts: true });
      } catch {
        // A failed hand-off just leaves the finished song paused, as before.
        if (options.handoff) {
          // Only if nothing new was picked meanwhile — a stale failure must not
          // mark a playing song as paused.
          if (selectionGenRef.current === gen) setIsPlaying(false);
          return;
        }
        setError("Couldn't start radio.");
      } finally {
        setRadioLoading(false);
      }
    },
    [playRadio, getAudio, unlockPlayback],
  );

  const reshuffleRadio = useCallback(() => {
    // Always a user gesture (the Radio page's shuffle control).
    unlockPlayback();
    if (!queue.length) return;
    activateIndex(rotate(queue), 0, true);
  }, [queue, activateIndex, unlockPlayback, rotate]);

  const pause = useCallback(() => {
    const audio = audioRef.current;
    if (audio && !audio.paused) {
      userPausedRef.current = true;
      audio.pause();
    }
  }, []);

  const stopRadio = useCallback(() => {
    selectionGenRef.current += 1;
    setRadioMode(false);
    radioModeRef.current = false;
    setRadioStationKey(null);
    const audio = audioRef.current;
    if (audio) {
      userPausedRef.current = true;
      audio.pause();
    }
  }, []);

  const next = useCallback(() => {
    unlockPlayback();
    if (index + 1 < queue.length) activateIndex(queue, index + 1, true);
    else if (radioModeRef.current && queue.length)
      activateIndex(rotate(queue), 0, true);
  }, [index, queue, activateIndex, unlockPlayback, rotate]);

  const seek = useCallback((fraction: number) => {
    const audio = audioRef.current;
    if (!audio || !audio.duration || !Number.isFinite(audio.duration)) return;
    audio.currentTime = Math.max(0, Math.min(1, fraction)) * audio.duration;
  }, []);

  const prev = useCallback(() => {
    unlockPlayback();
    // Restart current if more than 3s in or already at the first track.
    const audio = audioRef.current;
    if (index <= 0 || (audio && audio.currentTime > 3)) {
      seek(0);
      return;
    }
    activateIndex(queue, index - 1, true);
  }, [index, queue, activateIndex, seek, unlockPlayback]);

  const setVolume = useCallback((v: number) => {
    setVolumeState(Math.max(0, Math.min(1, v)));
  }, []);

  // Keep the "ended" auto-advance handler pointing at the latest queue/index.
  useEffect(() => {
    advanceRef.current = () => {
      // A user-initiated pause must never be overridden by auto-advance.
      if (userPausedRef.current) return;
      if (index + 1 < queue.length) {
        activateIndex(queue, index + 1, true);
      } else if (radioModeRef.current && queue.length) {
        // Radio mode never ends: rebuild the rotation and keep going.
        activateIndex(rotate(queue), 0, true);
      } else if (queue.length && queue[queue.length - 1].sourceType !== "voice") {
        // Karl, 5 Dec 2026: "When you click a song the radio starts." A song
        // or album picked from the library hands off to Melori Radio when it
        // ends instead of going silent. Voice clips (book samples, the door's
        // featured single) are one-offs and still just stop.
        void startRadio("all", { handoff: true });
      } else {
        // Last track finished: stop cleanly but keep it shown, paused at its
        // end. Do NOT reset progress or clear `current` (no placeholder wipe).
        setIsPlaying(false);
      }
    };
  }, [index, queue, activateIndex, rotate, startRadio]);

  // --- OS media session -----------------------------------------------------
  // Publishes the playing track to the OS so Bluetooth head units (AVRCP),
  // CarPlay, Android Auto and lock screens show real title/artist/artwork and
  // their hardware buttons drive this player instead of showing "Unknown".
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) {
      return;
    }
    const ms = navigator.mediaSession;
    if (!current) {
      try {
        ms.metadata = null;
      } catch {
        /* ignore */
      }
      return;
    }
    try {
      ms.metadata = new MediaMetadata({
        title: current.title || "MELORI MUSIC",
        artist: current.artistName || "MELORI MUSIC",
        album: current.album || "MELORI MUSIC",
        artwork: current.coverUrl
          ? [
              // Same URL at several advertised sizes — head units pick what
              // fits. The sizes hint is a preference signal, not a promise.
              { src: current.coverUrl, sizes: "96x96", type: "image/jpeg" },
              { src: current.coverUrl, sizes: "256x256", type: "image/jpeg" },
              { src: current.coverUrl, sizes: "512x512", type: "image/jpeg" },
            ]
          : [],
      });
    } catch {
      /* older browsers may throw constructing MediaMetadata; ignore */
    }
  }, [current]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) {
      return;
    }
    try {
      navigator.mediaSession.playbackState = isPlaying
        ? "playing"
        : current
          ? "paused"
          : "none";
    } catch {
      /* ignore */
    }
  }, [isPlaying, current]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) {
      return;
    }
    if (typeof navigator.mediaSession.setPositionState !== "function") return;
    if (!Number.isFinite(duration) || duration <= 0) return;
    if (!Number.isFinite(currentTime) || currentTime < 0) return;
    try {
      navigator.mediaSession.setPositionState({
        duration,
        position: Math.min(currentTime, duration),
        playbackRate: 1,
      });
    } catch {
      /* some browsers reject stale states — ignore */
    }
  }, [currentTime, duration]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) {
      return;
    }
    const ms = navigator.mediaSession;
    const setHandler = (
      action: MediaSessionAction,
      handler: MediaSessionActionHandler | null,
    ) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        /* action unsupported on this browser — ignore */
      }
    };
    setHandler("play", () => {
      if (!isPlaying) togglePlay();
    });
    setHandler("pause", () => {
      if (isPlaying) togglePlay();
    });
    setHandler("nexttrack", () => next());
    setHandler("previoustrack", () => prev());
    // Some head units send stop instead of pause when audio is cut.
    setHandler("stop", () => {
      if (isPlaying) pause();
    });
    return () => {
      setHandler("play", null);
      setHandler("pause", null);
      setHandler("nexttrack", null);
      setHandler("previoustrack", null);
      setHandler("stop", null);
    };
  }, [isPlaying, togglePlay, next, prev, pause]);

  return (
    <PlayerContext.Provider
      value={{
        current,
        queue,
        index,
        isPlaying,
        isLoading,
        currentTime,
        duration,
        volume,
        muted,
        error,
        playCounts,
        radioMode,
        radioLoading,
        radioStationKey,
        startRadio,
        playRadio,
        reshuffleRadio,
        stopRadio,
        hasNext: index + 1 < queue.length,
        hasPrev: queue.length > 1 && index > 0,
        playQueue,
        togglePlay,
        playAudible,
        pause,
        next,
        prev,
        seek,
        setVolume,
        setMuted,
        unlockPlayback,
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
}
