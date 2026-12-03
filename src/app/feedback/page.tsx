import type { Metadata } from "next";
import FeedbackForm from "@/components/feedback/FeedbackForm";

// Public (see PUBLIC_EXACT in src/proxy.ts): Android beta testers and visitors
// can leave a rating without signing in. Static on purpose — platform and
// ?from= are read on the client, so nothing here makes the route dynamic
// (no-store, which WKWebView treats as a failed load).

export const metadata: Metadata = {
  title: "Rate Melori",
  description: "Tell us what you think of Melori. Leave a star rating and a comment.",
  alternates: { canonical: "/feedback" },
};

export default function FeedbackPage() {
  return (
    <div className="bg-brand-background text-text-primary">
      <div className="max-w-md mx-auto px-4 pt-10 pb-16">
        <p className="text-xs font-semibold uppercase tracking-widest text-brand-primary mb-3">
          Feedback
        </p>
        <h1 className="text-3xl font-bold leading-tight mb-3">Rate Melori</h1>
        <p className="text-text-secondary mb-8">
          Melori is built by an independent creator, for independent creators. Tell us how
          it&apos;s going. Every rating and comment is read.
        </p>
        <FeedbackForm />
      </div>
    </div>
  );
}
