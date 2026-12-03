"use client";

// The two parts of the door that need the browser. Everything else on the
// homepage is a cached server render (src/app/platform/page.tsx).

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { safeNextPath } from "@/lib/mediaSetupMarker";
import { doorReason } from "@/lib/doorReason";
import { enterSignedIn } from "@/lib/enterSignedIn";

/**
 * A member who is already signed in has no business on the door.
 *
 * The proxy decides who lands here from an `sb-*-auth-token` COOKIE. WebKit's
 * ITP caps script-written cookies at 7 days, so an iOS member can hold a live
 * session in the localStorage mirror with no cookie left, and the proxy sends
 * them here. getSession() reads the mirror too, so this catches exactly that
 * case and forwards them on (back to ?next= if a shared link brought them).
 * This runs in the browser only: no sign-in check in the server render, so the
 * page stays cached.
 */
export function DoorSessionForward() {
  useEffect(() => {
    let active = true;
    const next = safeNextPath(new URLSearchParams(window.location.search).get("next"));
    void supabase.auth.getSession().then(({ data }) => {
      // Full page load: this page is the cached door, see src/lib/enterSignedIn.ts.
      if (active && data.session) enterSignedIn(next);
    });
    return () => {
      active = false;
    };
  }, []);
  return null;
}

/**
 * The hero photo (creators in the studio), with the cast line under it.
 *
 * It lives in Supabase Storage (images/site/) so Karl can swap it without a
 * deploy. A missing photo must never render as broken alt text: it falls back
 * to the brand gradient, and the cast line hides with it. Two failure paths:
 * onError for a failure after hydration, and the ref check for a 404 that
 * landed before React was listening (complete with nothing decoded).
 */
export function DoorHeroPhoto({
  src,
  mobileSrc,
  children,
}: {
  src: string;
  mobileSrc: string;
  children?: React.ReactNode;
}) {
  const [failed, setFailed] = useState(!src);
  return (
    <figure className="m-0">
      <div className="relative overflow-hidden rounded-3xl border border-white/10">
        {failed ? (
          <div
            aria-hidden="true"
            className="aspect-[4/3] w-full bg-[radial-gradient(ellipse_at_50%_20%,#2a2113_0%,#141210_45%,#0a0a0a_100%)]"
          />
        ) : (
          <picture>
            <source media="(max-width: 639px)" srcSet={mobileSrc} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt="Melori creators in a studio session"
              style={{ objectPosition: "center 34%" }}
              ref={(el) => {
                if (el && el.complete && el.naturalWidth === 0) setFailed(true);
              }}
              onError={() => setFailed(true)}
              fetchPriority="high"
              className="aspect-[4/3] w-full object-cover"
            />
          </picture>
        )}
      </div>
      {!failed && children}
    </figure>
  );
}

/**
 * "Sign in to see your messages." when the proxy sent them here from Chat.
 * Read after mount so the server render and the first client render match.
 */
export function DoorReason() {
  const [reason, setReason] = useState<string | null>(null);
  useEffect(() => {
    setReason(doorReason(window.location.search));
  }, []);
  if (!reason) return null;
  return (
    <div className="mx-auto max-w-6xl px-4 pt-2">
      <div className="flex flex-wrap items-center justify-center gap-x-2 rounded-xl border border-melori-teal/30 bg-melori-teal/10 px-4 py-3 text-center text-sm font-semibold text-melori-teal">
        <p data-testid="door-reason">{reason}</p>
        <a href="https://melorimusic.org/login" className="underline">
          Sign in
        </a>
      </div>
    </div>
  );
}
