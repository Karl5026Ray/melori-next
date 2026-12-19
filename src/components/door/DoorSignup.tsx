"use client";

// The sign-up form on the door (/platform). Moved here unchanged from the old
// all-client door page when the homepage was rebuilt (Karl, 2 Dec 2026), so
// the page around it can be a cached server page. Email and password only
// (Karl, 2026-09-10); see the long note in src/app/platform/page.tsx history
// for the melori.org hand-off.

import { safeNextPath } from "@/lib/mediaSetupMarker";
import { START_PATH } from "@/lib/profileSetup";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import SocialSignInButtons from "@/components/auth/SocialSignInButtons";
import { enterSignedIn } from "@/lib/enterSignedIn";
import AgeAttestation, {
  ageAttestationMetadata,
} from "@/components/auth/AgeAttestation";

const APP_ORIGIN = "https://melorimusic.org";

type Phase = "form" | "confirm" | "ready";

/** True on melori.org, where a session made here cannot carry over. */
function onDoorOnlyHost(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname.toLowerCase();
  return host === "melori.org" || host === "www.melori.org";
}

export default function DoorSignup() {
  // Where a door sign-up goes next: the shared link that brought them here
  // (?next=, set by the proxy) if there is one, otherwise /auth/start, which
  // shows a new member their own page first (Karl, 20 Oct 2026).
  const [afterSignup, setAfterSignup] = useState(START_PATH);
  useEffect(() => {
    setAfterSignup(
      safeNextPath(new URLSearchParams(window.location.search).get("next"), START_PATH),
    );
  }, []);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // Required "I am 16 or older" attestation (platform minimum age is 16).
  const [ageAttested, setAgeAttested] = useState(false);
  const [ageMissing, setAgeMissing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [phase, setPhase] = useState<Phase>("form");
  const [resending, setResending] = useState(false);
  const emailRedirectTo = `${APP_ORIGIN}/auth/callback?next=${encodeURIComponent(afterSignup)}`;

  const handleResend = async () => {
    setResending(true);
    setError("");
    try {
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo },
      });
      if (resendError) throw resendError;
    } catch (err: any) {
      setError(err?.message ?? "Could not resend the confirmation email.");
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    // 8 matches Settings → Change password and the reset-password page.
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (!ageAttested) {
      // Shown next to the checkbox (AgeAttestation `missing`), not as a banner.
      setAgeMissing(true);
      return;
    }

    setLoading(true);
    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { role: "free", ...ageAttestationMetadata() },
          emailRedirectTo,
        },
      });
      if (signUpError) throw signUpError;

      const session = data.session;

      // No session means email confirmation is required.
      if (!session) {
        setPhase("confirm");
        setLoading(false);
        return;
      }

      // Seed the profile row while a token is in hand. /api/* is excluded from
      // the proxy matcher, so this resolves against the same deployment on
      // either host.
      try {
        await fetch("/api/social/profile/init", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ role: "free" }),
        });
      } catch {
        /* seeded on the next authed request */
      }

      // On melorimusic.org the session is already live on this host: go in.
      // On melori.org it cannot carry over, so show the hand-off button.
      if (!onDoorOnlyHost()) {
        enterSignedIn(afterSignup);
        return;
      }
      setPhase("ready");
      setLoading(false);
    } catch (err: any) {
      setError(err?.message ?? "Could not create your account.");
      setLoading(false);
    }
  };

  const inputClass =
    "w-full rounded-xl border border-white/10 bg-black/60 px-4 py-3 text-sm transition focus:border-[#c9a96e] focus:outline-none";
  const ctaClass =
    "w-full rounded-full bg-gradient-to-r from-[#c9a96e] to-[#a08050] py-3 text-sm font-semibold text-[#0a0a0a] transition disabled:opacity-50";


  return (
    <div className="mx-auto max-w-md">
      <div className="text-center">
        <h2 className="text-3xl font-bold leading-tight">Create your account</h2>
        <p className="mt-2 text-sm text-[#999]">
          All the music, free to every member. Live rooms, cinema nights, and a
          room full of creators &mdash; your catalog opens the moment you sign in.
        </p>
      </div>

        {error && (
          <p className="mt-6 rounded-xl bg-red-500/10 p-3 text-sm text-red-400">{error}</p>
        )}

        {phase === "form" && (
          <div className="mt-8">
            <SocialSignInButtons next={afterSignup} onError={setError} />
            <div className="my-5 flex items-center gap-3">
              <span className="h-px flex-1 bg-white/10" />
              <span className="text-xs text-[#888]">or use email</span>
              <span className="h-px flex-1 bg-white/10" />
            </div>
          </div>
        )}

        {phase === "form" && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <input
              id="door-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              className={inputClass}
            />
            <input
              type="password"
              required
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 8 characters)"
              className={inputClass}
            />
            <AgeAttestation
              checked={ageAttested}
              missing={ageMissing}
              onChange={setAgeAttested}
              termsHref={`${APP_ORIGIN}/terms`}
              privacyHref={`${APP_ORIGIN}/privacy`}
            />
            <button type="submit" disabled={loading} className={ctaClass}>
              {loading ? "Creating…" : "Create free account"}
            </button>
          </form>
        )}

        {phase === "confirm" && (
          <div className="mt-8 rounded-2xl border border-white/10 bg-white/[0.02] p-6 text-center">
            <p className="text-sm text-[#ddd]">
              Almost there &mdash; we sent a confirmation link to{" "}
              <span className="text-[#c9a96e]">{email}</span>.
            </p>
            <p className="mt-2 text-xs text-[#888]">
              Click it and you&apos;ll land on Melori, signed in. Check spam if it
              hasn&apos;t arrived in a minute.
            </p>
            <button
              type="button"
              onClick={handleResend}
              disabled={resending}
              className="mt-4 inline-flex items-center rounded-lg border border-[#c9a96e]/40 px-3 py-1.5 text-xs font-medium text-[#c9a96e] transition hover:bg-[#c9a96e]/10 disabled:opacity-50"
            >
              {resending ? "Resending…" : "Resend confirmation email"}
            </button>
          </div>
        )}

        {phase === "ready" && (
          <div className="mt-8 rounded-2xl border border-white/10 bg-white/[0.02] p-6 text-center">
            <p className="text-sm text-[#ddd]">
              You&apos;re in. Head over to Melori and sign in to start listening.
            </p>
            <a
              href={`${APP_ORIGIN}/login?email=${encodeURIComponent(email)}`}
              className="mt-4 inline-block w-full rounded-full bg-gradient-to-r from-[#c9a96e] to-[#a08050] py-3 text-sm font-semibold text-[#0a0a0a]"
            >
              Continue to Melori &rarr;
            </a>
          </div>
        )}

        <p className="mt-6 text-center text-sm text-[#888]">
          Already have an account?{" "}
          <a
            href={`${APP_ORIGIN}/login`}
            className="font-medium text-[#c9a96e] hover:underline"
          >
            Sign In
          </a>
        </p>
        <p className="mt-2 text-center text-xs text-[#666]">
          <a
            href={`${APP_ORIGIN}/forgot-password`}
            className="hover:text-[#c9a96e] hover:underline"
          >
            Forgot your password?
          </a>
        </p>

    </div>
  );
}
