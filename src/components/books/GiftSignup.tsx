"use client";

import { useState } from "react";
import { GIFTS } from "@/lib/gifts";

// "Free gift" box on /books and every book page (Karl, 5 Dec 2026). The reader
// picks a gift, leaves an email, and gets the PDF on screen right away and by
// email. The line under the button says plainly that joining means emails
// about new books, because that is what consent_email = true records.
export default function GiftSignup({ defaultGiftId, compact }: { defaultGiftId?: string; compact?: boolean }) {
  const [giftId, setGiftId] = useState(defaultGiftId ?? GIFTS[0]!.id);
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [company, setCompany] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [error, setError] = useState("");
  const [download, setDownload] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    setError("");
    try {
      const res = await fetch("/api/gift", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, firstName, giftId, company }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; download?: string };
      if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
      setDownload(data.download ?? GIFTS.find((g) => g.id === giftId)!.file);
      setState("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setState("error");
    }
  }

  const chosen = GIFTS.find((g) => g.id === giftId)!;

  return (
    <section
      data-testid="gift-signup"
      className={`rounded-2xl border border-brand-primary/40 bg-brand-primary/10 ${compact ? "p-4 sm:p-5" : "p-5 sm:p-6"}`}
    >
      {state === "done" ? (
        <div>
          <h2 className="text-xl font-bold">Your gift is ready</h2>
          <p className="mt-1 text-sm text-text-secondary">We also emailed you the link. Check your inbox (and spam, just in case).</p>
          <a
            href={download}
            target="_blank"
            rel="noopener"
            data-testid="gift-download"
            className="mt-4 inline-block rounded-full bg-brand-primary px-5 py-2.5 font-semibold text-white transition-colors hover:bg-brand-primary-dark"
          >
            Download {chosen.title}
          </a>
        </div>
      ) : (
        <form onSubmit={submit}>
          <h2 className="text-xl font-bold">Get a free gift</h2>
          <p className="mt-1 text-sm text-text-secondary">Pick one, leave your email, and it&apos;s yours.</p>

          <fieldset className="mt-4 grid gap-2 sm:grid-cols-2">
            <legend className="sr-only">Choose your gift</legend>
            {GIFTS.map((g) => (
              <label
                key={g.id}
                className={`cursor-pointer rounded-xl border p-3 transition-colors ${
                  giftId === g.id ? "border-brand-primary bg-brand-primary/15" : "border-brand-border hover:border-brand-primary/60"
                }`}
              >
                <input
                  type="radio"
                  name="gift"
                  value={g.id}
                  checked={giftId === g.id}
                  onChange={() => setGiftId(g.id)}
                  className="sr-only"
                />
                <span className="block text-sm font-semibold">{g.title}</span>
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-brand-primary">{g.forWho}</span>
                <span className="mt-1 block text-xs text-text-secondary">{g.description}</span>
              </label>
            ))}
          </fieldset>

          <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_1.4fr_auto]">
            <input
              type="text"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="First name (optional)"
              autoComplete="given-name"
              maxLength={60}
              className="rounded-full border border-brand-border bg-transparent px-4 py-2.5 text-sm"
            />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Your email"
              autoComplete="email"
              aria-label="Your email"
              className="rounded-full border border-brand-border bg-transparent px-4 py-2.5 text-sm"
            />
            {/* Honeypot: hidden from people, filled by bots. */}
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              className="hidden"
              aria-hidden
            />
            <button
              type="submit"
              disabled={state === "sending"}
              className="rounded-full bg-brand-primary px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-primary-dark disabled:opacity-60"
            >
              {state === "sending" ? "Sending…" : "Send my gift"}
            </button>
          </div>
          {error && (
            <p role="alert" className="mt-2 text-sm text-red-400">
              {error}
            </p>
          )}
          <p className="mt-3 text-[11px] text-text-secondary">
            You&apos;ll also get an occasional email from Karl Ray about new books. Unsubscribe anytime.
          </p>
        </form>
      )}
    </section>
  );
}
