"use client";

import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import { authHeaders } from "@/lib/authClient";
import { getNativePlatform, type NativePlatform } from "@/lib/native-app";
import { FEEDBACK_MAX_COMMENT } from "@/lib/feedback";

const inputClass =
  "w-full rounded-lg border border-input-border bg-brand-muted px-3 py-3 text-base text-text-primary placeholder:text-text-secondary/60 focus:border-brand-primary focus:outline-none";

const LABELS = ["", "Not for me", "Needs work", "It's okay", "Really good", "Love it"];

// The in-app feedback form (Karl, 2026-12-03). Rating, comment, or both;
// email optional (only if they want a reply). Platform is detected so Karl can
// tell Android-tester feedback from the website.
export default function FeedbackForm() {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState(""); // honeypot
  const [platform, setPlatform] = useState<NativePlatform>("web");
  const [from, setFrom] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    setPlatform(getNativePlatform());
    const f = new URLSearchParams(window.location.search).get("from");
    if (f && f.startsWith("/")) setFrom(f.slice(0, 200));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!rating && !comment.trim()) {
      setError("Tap a star rating or write a comment.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeaders()) },
        body: JSON.stringify({
          rating: rating || null,
          comment,
          email,
          company,
          platform,
          page: from ?? "/feedback",
          source: "feedback_page",
        }),
      });
      if (res.ok) {
        setDone(true);
        return;
      }
      const data = await res.json().catch(() => ({}));
      setError(data?.error ?? "Something went wrong. Please try again.");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-xl border border-brand-border bg-brand-surface p-6 text-center">
        <p className="text-2xl mb-2">🎶</p>
        <h2 className="text-xl font-semibold mb-2">Thank you!</h2>
        <p className="text-text-secondary">
          Karl reads every one of these. Your feedback helps shape what Melori becomes.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-5">
      <div>
        <p className="font-semibold mb-2">How do you like Melori?</p>
        <div className="flex gap-1" role="radiogroup" aria-label="Star rating">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={rating === n}
              aria-label={`${n} star${n > 1 ? "s" : ""}`}
              onClick={() => setRating(rating === n ? 0 : n)}
              className="p-1.5 min-h-[44px] min-w-[44px] flex items-center justify-center"
            >
              <Star
                className={`h-8 w-8 transition ${
                  n <= rating ? "fill-[#c9a96e] text-[#c9a96e]" : "text-text-secondary/50"
                }`}
              />
            </button>
          ))}
        </div>
        <p className="text-sm text-text-secondary mt-1 h-5">{LABELS[rating]}</p>
      </div>

      <label className="grid gap-2">
        <span className="font-semibold">What should we keep, fix or add?</span>
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={FEEDBACK_MAX_COMMENT}
          rows={5}
          placeholder="Tell us what you love, what's confusing, or what's broken…"
          className={inputClass}
        />
      </label>

      <label className="grid gap-2">
        <span className="font-semibold">
          Email <span className="font-normal text-text-secondary">(optional, only if you want a reply)</span>
        </span>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          placeholder="you@example.com"
          className={inputClass}
        />
      </label>

      {/* Honeypot — hidden from people, tempting to bots. */}
      <input
        type="text"
        tabIndex={-1}
        autoComplete="off"
        value={company}
        onChange={(e) => setCompany(e.target.value)}
        className="hidden"
        aria-hidden="true"
      />

      {error && <p className="text-sm text-red-400">{error}</p>}

      <button
        type="submit"
        disabled={submitting}
        className="min-h-[48px] rounded-full bg-brand-primary px-6 font-semibold text-white disabled:opacity-60"
      >
        {submitting ? "Sending…" : "Send feedback"}
      </button>
    </form>
  );
}
