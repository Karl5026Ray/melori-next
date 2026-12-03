import type { Metadata } from "next";
import ShareAppCard from "@/components/share/ShareAppCard";
import RateMeloriCard from "@/components/share/RateMeloriCard";
import FeedbackForm from "@/components/feedback/FeedbackForm";

// /share — Share & Feedback. Karl, 2026-12-03: "a way to share the app and ask
// people to review it and leave comments etc on the app itself."
//
// Share first, then rate, then comment. The comments box is the same
// FeedbackForm as /feedback, so everything lands in Admin > Feedback.
//
// Public (see PUBLIC_EXACT in src/proxy.ts): people arrive here from a shared
// link with no account, and leaving a comment must not need one. Static on
// purpose — platform and sign-in state are read on the client, so nothing
// makes the route dynamic (no-store, which WKWebView treats as a failed load).

export const metadata: Metadata = {
  title: "Share & Feedback",
  description:
    "Share the Melori app with a friend, rate it in the store, and tell the team what you think.",
  alternates: { canonical: "/share" },
};

export default function SharePage() {
  return (
    <div className="bg-brand-background text-text-primary">
      <div className="mx-auto max-w-md px-4 pb-16 pt-10">
        <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-brand-primary">
          Share &amp; feedback
        </p>
        <h1 className="mb-3 text-3xl font-bold leading-tight">Help Melori grow</h1>
        <p className="mb-6 text-text-secondary">
          Melori is free and independent. Sharing it, rating it and telling us what to fix are
          the three things that help most.
        </p>
        <div className="grid gap-4">
          <ShareAppCard />
          <RateMeloriCard />
          <section className="rounded-2xl border border-brand-border bg-brand-surface p-5">
            <h2 className="mb-1 text-lg font-bold">Tell us what you think</h2>
            <p className="mb-4 text-sm text-text-secondary">
              Love something, found a bug, have an idea? It goes straight to the team.
            </p>
            <FeedbackForm />
          </section>
        </div>
      </div>
    </div>
  );
}
