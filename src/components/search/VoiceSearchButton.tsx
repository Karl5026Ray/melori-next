"use client";

// Mic button for the search box. Tap, speak ("gospel", "Gloria Joy Rivers"),
// and the words drop into the box. Renders nothing where the browser has no
// speech recognizer or inside the native app (see lib/voiceSearch.ts).

import { useEffect, useRef, useState } from "react";
import { isNativeApp } from "@/lib/native-app";
import {
  cleanSpokenQuery,
  getRecognizer,
  voiceErrorMessage,
  type SpeechRecognitionLike,
} from "@/lib/voiceSearch";

export default function VoiceSearchButton({
  onResult,
  onError,
}: {
  onResult: (query: string) => void;
  onError?: (message: string | null) => void;
}) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechRecognitionLike | null>(null);

  // Decide after mount: the server render has no window, so the button only
  // appears once we know the browser can do it (no flash of a dead button).
  useEffect(() => {
    setSupported(
      getRecognizer(window as unknown as Parameters<typeof getRecognizer>[0], isNativeApp()) !== null,
    );
    return () => recRef.current?.abort();
  }, []);

  if (!supported) return null;

  function toggle() {
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const Ctor = getRecognizer(window as unknown as Parameters<typeof getRecognizer>[0], isNativeApp());
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = navigator.language || "en-US";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.continuous = false;
    rec.onresult = (e) => {
      const heard = Array.from(e.results)
        .map((r) => r[0]?.transcript ?? "")
        .join(" ");
      const q = cleanSpokenQuery(heard);
      if (q) onResult(q);
    };
    rec.onerror = (e) => onError?.(voiceErrorMessage(e.error));
    rec.onend = () => setListening(false);
    recRef.current = rec;
    onError?.(null);
    try {
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={listening ? "Stop listening" : "Search by voice"}
      aria-pressed={listening}
      title={listening ? "Listening… tap to stop" : "Search by voice"}
      className={`absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full transition-colors ${
        listening
          ? "animate-pulse bg-brand-primary text-white"
          : "text-text-secondary hover:text-brand-primary"
      }`}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="9" y="2" width="6" height="12" rx="3" />
        <path d="M5 10a7 7 0 0 0 14 0" />
        <line x1="12" y1="17" x2="12" y2="22" />
      </svg>
    </button>
  );
}
