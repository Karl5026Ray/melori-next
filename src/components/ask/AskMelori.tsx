"use client";

import { useState } from "react";
import Link from "next/link";
import { Search, ShieldCheck } from "lucide-react";
import { checkedLabel, kindLabel, QUESTION_MAX, type BrainFact } from "@/lib/brain";

const inputClass =
  "w-full rounded-lg border border-input-border bg-brand-muted px-3 py-3 text-base text-text-primary placeholder:text-text-secondary/60 focus:border-brand-primary focus:outline-none";

const EXAMPLES = ["Who is SHADAI?", "Who sings Ride The Wave?", "How much is a headshot session?", "What is Melori?"];

type Fact = Pick<BrainFact, "id" | "kind" | "title" | "body" | "url" | "source_label" | "last_checked_at">;

// Ask Melori (Melori Brain, Karl 18 Dec 2026). Answers are verified facts only,
// shown as cards with where they came from and when they were checked. No AI
// writes the answer, so nothing can be made up.
export default function AskMelori() {
  const [q, setQ] = useState("");
  const [asked, setAsked] = useState<string | null>(null);
  const [facts, setFacts] = useState<Fact[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ask(question: string) {
    const text = question.trim();
    if (!text) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q: text }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error ?? "Something went wrong. Please try again.");
      setAsked(text);
      setFacts(data.facts ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(q);
        }}
        className="flex gap-2"
      >
        <label htmlFor="ask-melori" className="sr-only">
          Your question
        </label>
        <input
          id="ask-melori"
          className={inputClass}
          value={q}
          maxLength={QUESTION_MAX}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Ask about an artist, song or service"
          autoComplete="off"
        />
        <button
          type="submit"
          disabled={loading || !q.trim()}
          className="shrink-0 inline-flex items-center gap-2 rounded-lg bg-brand-primary px-4 py-3 font-semibold text-white disabled:opacity-50"
        >
          <Search className="h-4 w-4" aria-hidden />
          {loading ? "Looking…" : "Ask"}
        </button>
      </form>

      {!asked && (
        <div className="mt-4 flex flex-wrap gap-2">
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => {
                setQ(ex);
                ask(ex);
              }}
              className="rounded-full border border-input-border px-3 py-1.5 text-sm text-text-secondary hover:border-brand-primary hover:text-text-primary"
            >
              {ex}
            </button>
          ))}
        </div>
      )}

      {error && <p className="mt-4 text-sm text-red-400">{error}</p>}

      {asked && !error && (
        <div className="mt-8" aria-live="polite">
          {facts.length === 0 ? (
            <div className="rounded-xl border border-input-border p-4">
              <p className="font-semibold mb-1">We don&apos;t have a checked answer for that yet.</p>
              <p className="text-text-secondary text-sm">
                Your question was sent to the Melori team, so the answer can be added. Try asking with
                an artist, song or album name.
              </p>
            </div>
          ) : (
            <ul className="grid gap-3">
              {facts.map((f) => (
                <li key={f.id} className="rounded-xl border border-input-border bg-brand-muted/40 p-4">
                  <p className="text-xs uppercase tracking-wide text-brand-primary mb-1">{kindLabel(f.kind)}</p>
                  <p className="font-semibold mb-1">{f.title}</p>
                  <p className="text-text-secondary whitespace-pre-wrap">{f.body}</p>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary">
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                      {f.source_label}
                      {checkedLabel(f.last_checked_at) ? ` · ${checkedLabel(f.last_checked_at)}` : ""}
                    </span>
                    {f.url && (
                      <Link href={f.url} className="font-semibold text-brand-primary hover:underline">
                        Open
                      </Link>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
