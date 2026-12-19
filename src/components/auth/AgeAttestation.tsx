"use client";

import { PLATFORM_MIN_AGE } from "@/lib/age";

// Required "I am 16 or older" checkbox for the email signup forms (/register
// and the /platform door). Melori's minimum age is 16.
//
// Signup is client-side Supabase auth (supabase.auth.signUp), so the
// attestation is recorded in the new user's metadata via ageAttestationMetadata()
// at signUp — there is no API route of ours in that path to stamp it.
export default function AgeAttestation({
  checked,
  onChange,
  termsHref = "/terms",
  privacyHref = "/privacy",
  missing = false,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  termsHref?: string;
  privacyHref?: string;
  /** True after a submit attempt with the box unticked: shows the reason right here. */
  missing?: boolean;
}) {
  // Skip report, Dec 2026: a greyed-out "Create free account" button looked
  // broken. The button now stays active; the line below says what the box is
  // for, and a submit without it explains itself next to the box instead of
  // in an error banner at the top of the form. (No native `required`: the
  // browser bubble would fire before our message and differs per browser.)
  return (
    <div className="space-y-1.5">
    <p className="text-left text-xs text-[#888]">{AGE_ATTESTATION_HINT}</p>
    <label className={`flex items-start gap-3 text-left text-xs leading-relaxed text-[#aaa] ${missing && !checked ? "rounded-lg ring-1 ring-red-400/60 p-2 -m-2" : ""}`}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        data-testid="age-attestation"
        aria-invalid={missing && !checked}
        aria-describedby={missing && !checked ? "age-attestation-missing" : undefined}
        className="mt-0.5 h-4 w-4 shrink-0 accent-[#c9a96e]"
      />
      <span>
        I am {PLATFORM_MIN_AGE} or older, and I agree to the{" "}
        <a href={termsHref} target="_blank" rel="noreferrer" className="text-[#c9a96e] underline">
          Terms
        </a>{" "}
        and{" "}
        <a href={privacyHref} target="_blank" rel="noreferrer" className="text-[#c9a96e] underline">
          Privacy Policy
        </a>
        .
      </span>
    </label>
    {missing && !checked && (
      <p id="age-attestation-missing" role="alert" className="text-left text-xs text-red-400">
        {AGE_ATTESTATION_REQUIRED}
      </p>
    )}
    </div>
  );
}

export const AGE_ATTESTATION_HINT = "Check the box below to create your account.";

export const AGE_ATTESTATION_REQUIRED = `Check the box to confirm you are ${PLATFORM_MIN_AGE} or older and agree to the Terms.`;

/** user_metadata fields stamped on the account at signUp. */
export function ageAttestationMetadata(now: Date = new Date()) {
  return {
    age_attested_at: now.toISOString(),
    age_attested_min: PLATFORM_MIN_AGE,
  };
}
