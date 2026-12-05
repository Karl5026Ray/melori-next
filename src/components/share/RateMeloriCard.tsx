"use client";

import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import {
  ANDROID_ON_PLAY_STORE,
  APP_STORE_REVIEW_URL,
  APP_STORE_URL,
} from "@/lib/appLinks";
import { PLAY_INSTALL_URL } from "@/lib/androidBeta";
import { getNativePlatform, type NativePlatform } from "@/lib/native-app";

// "Rate Melori" + "Get the app" on /share.
//
// The rating button is a plain link to the store's own review page. That is
// the user-initiated path Apple allows (guideline 5.6.1 only bans custom
// in-app rating prompts; the automatic prompt is the system one, see
// src/lib/appReview.ts). Everyone sees the same button whatever they think of
// the app — no "do you like it?" gate first.
//
// Android has no public Play listing yet (closed testing), so there is nothing
// to rate there: Android visitors get the beta signup instead. When
// ANDROID_ON_PLAY_STORE flips, they get the Play listing.

export default function RateMeloriCard() {
  const [platform, setPlatform] = useState<NativePlatform>("web");
  const [isAndroidPhone, setIsAndroidPhone] = useState(false);

  useEffect(() => {
    setPlatform(getNativePlatform());
    setIsAndroidPhone(/Android/i.test(navigator.userAgent));
  }, []);

  const inApp = platform !== "web";
  const android = platform === "android" || (platform === "web" && isAndroidPhone);

  return (
    <section className="rounded-2xl border border-brand-border bg-brand-surface p-5">
      <h2 className="text-lg font-bold">Rate &amp; review</h2>
      <p className="mt-1 text-sm text-text-secondary">
        A rating in the store is the biggest help a new app can get. It takes ten seconds.
      </p>

      {!android && (
        <a
          href={APP_STORE_REVIEW_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-full border border-brand-primary px-5 py-3 text-sm font-bold text-text-primary transition-colors hover:bg-brand-primary/10"
        >
          <Star className="h-4 w-4 text-brand-primary" aria-hidden />
          Rate Melori on the App Store
        </a>
      )}

      {android &&
        (ANDROID_ON_PLAY_STORE ? (
          <a
            href={PLAY_INSTALL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-full border border-brand-primary px-5 py-3 text-sm font-bold text-text-primary transition-colors hover:bg-brand-primary/10"
          >
            <Star className="h-4 w-4 text-brand-primary" aria-hidden />
            Rate Melori on Google Play
          </a>
        ) : (
          <p className="mt-4 rounded-xl border border-brand-border bg-brand-background p-3 text-sm text-text-secondary">
            Google Play reviews open when Melori leaves beta. Until then, the comments box
            below goes straight to the team.
          </p>
        ))}

      {!inApp && (
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <a
            href={APP_STORE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-xl border border-brand-border bg-white/[0.03] px-3 py-2.5 text-center text-sm font-semibold text-text-primary hover:border-brand-primary"
          >
            Get it on iPhone
          </a>
          <a
            href={ANDROID_ON_PLAY_STORE ? PLAY_INSTALL_URL : "/android?src=share"}
            className="rounded-xl border border-brand-border bg-white/[0.03] px-3 py-2.5 text-center text-sm font-semibold text-text-primary hover:border-brand-primary"
          >
            {ANDROID_ON_PLAY_STORE ? "Get it on Android" : "Join the Android beta"}
          </a>
        </div>
      )}
    </section>
  );
}
