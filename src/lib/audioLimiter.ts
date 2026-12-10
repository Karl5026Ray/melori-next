// Loudness limiter for the shared player (Karl, 10 Dec 2026: "need to add a
// limiter in case some songs are loud on radio").
//
// HOW IT WORKS
// The player's one <audio> element is routed through Web Audio:
//
//   <audio> -> DynamicsCompressor -> Gain (listener volume) -> speakers
//
// The compressor pulls loud masters down and its built-in makeup gain lifts
// quiet ones a little, the way a radio station levels its programme. Measured
// in Chrome with full-scale vs -20 dB test tones: a 20 dB gap between two
// songs becomes about 9.5 dB.
//
// The listener's volume is applied AFTER the compressor, on the gain node. Set
// on the element (before the compressor) the makeup gain fights it, and the
// slider's 1.0 -> 0.25 only moved the level about 3 dB. So while the limiter
// is on, the element itself stays at volume 1. `muted` stays on the element:
// a muted element feeds silence into the graph, which is what we want.
//
// WHERE IT RUNS
// Chromium and Firefox browsers, desktop and Android. Not on iPhone/iPad (any
// browser there is WebKit), not in desktop Safari, and not inside the native
// app: routing an <audio> element through Web Audio there can stop the sound
// when the screen locks or the app goes to the background, and radio is
// listened to exactly that way. Those listeners hear the song unlimited, as
// before.
//
// SAFETY
// Web Audio only passes cross-origin audio when it was fetched with CORS, or
// it outputs silence. So when the limiter is supported the element is given
// crossOrigin="anonymous" the moment it is created, before any src. All song
// audio comes from Supabase Storage, which sends Access-Control-Allow-Origin
// (the join page's theme song already plays through Web Audio this way), and
// host clips are our own files. The graph is built only inside a user gesture,
// so its AudioContext starts running, and it is resumed on every play.

export const LIMITER_SETTINGS = {
  threshold: -18, // dB
  knee: 8, // dB
  ratio: 4,
  attack: 0.005, // s
  release: 0.3, // s
} as const;

type WindowWithAudio = typeof globalThis & {
  webkitAudioContext?: typeof AudioContext;
  Capacitor?: { isNativePlatform?: () => boolean };
};

// Pure check on a user-agent string, so it can be unit tested.
export function limiterSupportedFor(
  ua: string,
  opts: { maxTouchPoints?: number; platform?: string; native?: boolean } = {},
): boolean {
  if (opts.native) return false;
  // iPhone, iPad, iPod — and iPadOS, which reports itself as a Mac with touch.
  if (/iPhone|iPad|iPod/i.test(ua)) return false;
  if (opts.platform === "MacIntel" && (opts.maxTouchPoints ?? 0) > 1) return false;
  // Desktop Safari: WebKit without a Chromium or Firefox token.
  const webkitOnly =
    /AppleWebKit/i.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS/i.test(ua);
  if (webkitOnly) return false;
  return /Chrome|Chromium|Edg|OPR|Firefox/i.test(ua);
}

export function limiterSupported(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as WindowWithAudio;
  if (!(w.AudioContext || w.webkitAudioContext)) return false;
  let native = false;
  try {
    native = !!w.Capacitor?.isNativePlatform?.();
  } catch {
    native = false;
  }
  return limiterSupportedFor(navigator.userAgent, {
    maxTouchPoints: navigator.maxTouchPoints,
    platform: navigator.platform,
    native,
  });
}

export interface Limiter {
  ctx: AudioContext;
  volume: GainNode;
}

// Build the graph for `audio`. Call only from a user gesture. Returns null if
// anything fails, in which case the element keeps playing directly.
export function attachLimiter(audio: HTMLAudioElement, volume: number): Limiter | null {
  try {
    const w = window as unknown as WindowWithAudio;
    const Ctx = w.AudioContext || w.webkitAudioContext;
    if (!Ctx) return null;
    const ctx = new Ctx();
    const source = ctx.createMediaElementSource(audio);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = LIMITER_SETTINGS.threshold;
    comp.knee.value = LIMITER_SETTINGS.knee;
    comp.ratio.value = LIMITER_SETTINGS.ratio;
    comp.attack.value = LIMITER_SETTINGS.attack;
    comp.release.value = LIMITER_SETTINGS.release;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(comp);
    comp.connect(gain);
    gain.connect(ctx.destination);
    audio.volume = 1;
    void ctx.resume().catch(() => undefined);
    return { ctx, volume: gain };
  } catch (err) {
    console.warn("[player] limiter unavailable, playing direct", err);
    return null;
  }
}
