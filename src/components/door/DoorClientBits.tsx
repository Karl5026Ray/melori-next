"use client";

// The two parts of the door that need the browser. Everything else on the
// homepage is a cached server render (src/app/platform/page.tsx).

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { safeNextPath } from "@/lib/mediaSetupMarker";
import { doorReason } from "@/lib/doorReason";
import { enterSignedIn } from "@/lib/enterSignedIn";

/**
 * Guest or member? The homepage is everyone's home screen (Karl, 2 Dec 2026),
 * so a signed-in member STAYS here and sees a Music button instead of the
 * sign-up parts (CSS in src/app/auth-door.css keys off data-melori-member).
 *
 * The pre-paint script in platform/layout.tsx sets the flag from the session
 * cookie; this confirms it against the real session (getSession also reads
 * the localStorage mirror, which outlives an ITP-capped cookie on iOS) and
 * clears it when the cookie was stale.
 *
 * One case still forwards: a shared link (?next=) brought a member here, so
 * send them on to it, with a full page load (src/lib/enterSignedIn.ts).
 * Runs in the browser only, so the page stays one cached document.
 */
export function DoorSessionMode() {
  useEffect(() => {
    let active = true;
    const rawNext = new URLSearchParams(window.location.search).get("next");
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const root = document.documentElement;
      if (data.session) {
        if (rawNext) {
          enterSignedIn(safeNextPath(rawNext));
          return;
        }
        root.setAttribute("data-melori-member", "");
      } else {
        root.removeAttribute("data-melori-member");
      }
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
  className = "",
  children,
}: {
  src: string;
  mobileSrc: string;
  className?: string;
  children?: React.ReactNode;
}) {
  const [failed, setFailed] = useState(!src);
  return (
    <figure className={`m-0 ${className}`}>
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
        <a href="https://melorimusic.org/social/auth" className="underline">
          Sign in
        </a>
      </div>
    </div>
  );
}
