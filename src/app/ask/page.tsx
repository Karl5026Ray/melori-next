import type { Metadata } from "next";
import AskMelori from "@/components/ask/AskMelori";

// Public (see PUBLIC_EXACT in src/proxy.ts): anyone can ask, signed in or not.
// Static on purpose: the question box runs on the client, so nothing here makes
// the route dynamic (no-store, which WKWebView treats as a failed load).

export const metadata: Metadata = {
  title: "Ask Melori",
  description:
    "Ask about Melori's artists, songs, albums, events and services. Answers come only from checked facts.",
  alternates: { canonical: "/ask" },
};

export default function AskPage() {
  return (
    <div className="bg-brand-background text-text-primary">
      <div className="max-w-xl mx-auto px-4 pt-10 pb-16">
        <p className="text-xs font-semibold uppercase tracking-widest text-brand-primary mb-3">
          Melori Brain
        </p>
        <h1 className="text-3xl font-bold leading-tight mb-3">Ask Melori</h1>
        <p className="text-text-secondary mb-8">
          Ask about our artists, songs, albums, events and services. Every answer comes from a
          checked fact, with the date it was checked. If we don&apos;t know, we say so.
        </p>
        <AskMelori />
      </div>
    </div>
  );
}
