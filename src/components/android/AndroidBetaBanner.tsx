"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { isNativeApp } from "@/lib/native-app";
import { BANNER_DISMISS_KEY, shouldShowAndroidBetaBanner } from "@/lib/androidBeta";

type ClientInfo = {
  userAgent: string;
  nativeApp: boolean;
  dismissed: boolean;
  installed: boolean;
};

/** Chrome's install event. Not in the DOM typings. */
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

/**
 * A thin, dismissible strip for Android phones browsing the website: Melori
 * isn't on Google Play yet, so it offers "Add to Home screen" instead. The site
 * installs as an app (src/app/manifest.ts). Where Chrome hands us its install
 * prompt, the button opens it; otherwise the strip says where the menu item is.
 *
 * Never inside the native app (MeloriApp UA / window.Capacitor /
 * data-native-app), never once it is already installed (standalone display),
 * never on iOS or desktop, never on /android itself or /admin.
 *
 * The strip is always in the HTML and hidden by CSS. ANDROID_STRIP_BOOTSTRAP
 * (src/lib/androidBeta.ts, run in the root layout before first paint) shows it
 * where it applies, so pages stay cached, hydration matches, and the page does
 * not jump when it appears. This component re-checks with the full rules after
 * mount and on every navigation, and owns the install and dismiss buttons.
 */
export default function AndroidBetaBanner() {
  const pathname = usePathname();
  const [info, setInfo] = useState<ClientInfo | null>(null);
  const [canPrompt, setCanPrompt] = useState(false);
  const promptRef = useRef<InstallPromptEvent | null>(null);

  useEffect(() => {
    let dismissed = false;
    try {
      dismissed = window.localStorage.getItem(BANNER_DISMISS_KEY) === "1";
    } catch {
      // storage blocked — show it; dismissal just won't stick
    }
    let nativeApp = false;
    try {
      nativeApp = isNativeApp() || document.documentElement.dataset.nativeApp === "1";
    } catch {
      nativeApp = false;
    }
    // melori.org is the signup door, a separate origin from the app (see
    // src/proxy.ts). Installing it would put the door, not Melori, on the
    // home screen, so the strip only runs on the app's own domain.
    const onDoorHost = /^(www\.)?melori\.org$/i.test(window.location.hostname);
    let installed = false;
    try {
      installed = window.matchMedia("(display-mode: standalone)").matches;
    } catch {
      installed = false;
    }
    setInfo({ userAgent: navigator.userAgent, nativeApp, dismissed: dismissed || onDoorHost, installed });

    const onPrompt = (e: Event) => {
      e.preventDefault(); // keep Chrome's own mini-bar away; our button opens it
      promptRef.current = e as InstallPromptEvent;
      setCanPrompt(true);
    };
    const onInstalled = () => setInfo((i) => (i ? { ...i, installed: true } : i));
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const visible = info
    ? !info.installed && shouldShowAndroidBetaBanner({ ...info, pathname })
    : null; // not known yet: leave the pre-paint decision alone
  useEffect(() => {
    if (visible === null) return;
    document.documentElement.toggleAttribute("data-android-strip", visible);
  }, [visible]);

  // Known not to apply here (iPhone, desktop, the native app): drop it entirely.
  if (visible === false) return null;

  const dismiss = () => {
    setInfo((i) => (i ? { ...i, dismissed: true } : i));
    try {
      window.localStorage.setItem(BANNER_DISMISS_KEY, "1");
    } catch {
      // ignore
    }
  };

  const install = async () => {
    const evt = promptRef.current;
    if (!evt) return;
    promptRef.current = null;
    setCanPrompt(false);
    try {
      await evt.prompt();
      await evt.userChoice;
    } catch {
      // the browser refused; the menu route in the text still works
    }
  };

  return (
    <div data-android-install-banner data-nosnippet className="bg-brand-surface border-b border-brand-border text-sm">
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2">
        <p className="flex-1 min-w-0 text-[13px] leading-snug text-text-secondary">
          {canPrompt ? (
            <>Put Melori on your home screen. Google Play coming soon.</>
          ) : (
            <>
              Get the Melori app: tap <span className="font-semibold text-text-primary">⋮</span>, then{" "}
              <span className="font-semibold text-brand-primary">Add to Home screen</span>. Google Play coming
              soon.
            </>
          )}
        </p>
        {canPrompt && (
          <button
            type="button"
            onClick={install}
            className="shrink-0 rounded-full bg-brand-primary px-3 py-1 text-[13px] font-semibold text-black hover:opacity-90"
          >
            Install
          </button>
        )}
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss"
          className="shrink-0 rounded-full p-1.5 text-text-secondary hover:bg-white/5 hover:text-text-primary"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
