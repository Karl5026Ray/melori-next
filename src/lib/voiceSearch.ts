// Voice search helpers (Karl, 2026-12-03: "add voice searches").
//
// The browser's own speech recognizer (Web Speech API) turns a spoken phrase
// into text; the search box then works exactly as if it had been typed.
// Nothing is recorded or sent to Melori — the browser vendor does the
// recognition, and only the final words land in the box.
//
// Pure functions live here so they can be tested without a browser.

/** Minimal shape of the browser recognizer we use. */
export interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

type RecognizerCtor = new () => SpeechRecognitionLike;

/**
 * The recognizer constructor if this browser has one and voice search makes
 * sense here, else null (the mic button then stays hidden).
 *
 * Hidden inside the native app: the iOS/Android shells don't declare
 * microphone/speech permissions, and asking WKWebView for the mic without
 * them gets the app killed by iOS. Phones still get voice typing from the
 * keyboard's own mic key there.
 */
export function getRecognizer(
  win: { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown } | undefined,
  isNative: boolean,
): RecognizerCtor | null {
  if (!win || isNative) return null;
  const ctor = (win.SpeechRecognition ?? win.webkitSpeechRecognition) as RecognizerCtor | undefined;
  return typeof ctor === "function" ? ctor : null;
}

/**
 * Turn what the recognizer heard into a search query: joins the pieces, trims
 * filler a person says to an assistant ("search for", "find me", "show me…"),
 * drops a trailing full stop some engines add, and squeezes spaces.
 */
export function cleanSpokenQuery(raw: string): string {
  let q = raw.replace(/\s+/g, " ").trim();
  q = q.replace(/^(hey melori[,\s]+)?(please\s+)?(search( for)?|find( me)?|look( up| for)?|show me|play)\s+/i, "");
  q = q.replace(/[.!?]+$/, "").trim();
  return q;
}

/** Plain-language message for a recognizer error, or null to stay quiet. */
export function voiceErrorMessage(code: string | undefined): string | null {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "Microphone is blocked. Allow it for melorimusic.org in your browser settings.";
    case "no-speech":
      return "Didn't catch that — tap the mic and try again.";
    case "audio-capture":
      return "No microphone found.";
    case "network":
      return "Voice search needs an internet connection.";
    case "aborted":
      return null;
    default:
      return "Voice search didn't work — try typing instead.";
  }
}
