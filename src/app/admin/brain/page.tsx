"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, EyeOff, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { authFetch } from "@/lib/authClient";
import { BRAIN_KINDS, checkedLabel, kindLabel, type BrainKind } from "@/lib/brain";

type Fact = {
  id: string;
  kind: BrainKind;
  title: string;
  subject: string | null;
  body: string;
  url: string | null;
  source_label: string;
  origin: "catalog_sync" | "manual";
  status: string;
  last_checked_at: string | null;
};
type Question = { id: string; question: string; ask_count: number; last_asked_at: string };
type Draft = { id?: string; kind: BrainKind; title: string; subject: string; body: string; url: string; source_label: string };

const EMPTY: Draft = { kind: "faq", title: "", subject: "", body: "", url: "", source_label: "Karl Ray, founder" };
const field =
  "w-full rounded-lg border border-white/15 bg-white/[0.03] px-3 py-2 text-base text-white placeholder:text-white/30 focus:border-[#c9a96e] focus:outline-none";

// Melori Brain review (Karl, 18 Dec 2026). Built for a phone: the few facts
// waiting for a yes/no at the top, then the questions nobody could answer, then
// his own facts. Same gate as /admin/feedback (admin_session cookie for the
// page, profiles.role === 'admin' on the API via authFetch).
export default function AdminBrainPage() {
  const [review, setReview] = useState<Fact[]>([]);
  const [manual, setManual] = useState<Fact[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [byKind, setByKind] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch("/api/admin/brain", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        setError("This page needs your Melori member login on an admin account. Sign in at /login, then reload.");
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? "Could not load Melori Brain.");
      setReview(data.review ?? []);
      setManual(data.manual ?? []);
      setQuestions(data.questions ?? []);
      setByKind(data.verifiedByKind ?? {});
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load Melori Brain.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function post(payload: Record<string, unknown>, okMsg?: string) {
    setError(null);
    const res = await authFetch("/api/admin/brain", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data?.error ?? "Could not update.");
      return null;
    }
    if (okMsg) setNotice(okMsg);
    await load();
    return data;
  }

  async function saveDraft() {
    if (!draft) return;
    setSaving(true);
    const { id, ...fact } = draft;
    const ok = await post(id ? { action: "edit", id, fact } : { action: "add", fact }, "Saved. It's live in Ask Melori.");
    setSaving(false);
    if (ok) setDraft(null);
  }

  const total = Object.values(byKind).reduce((a, b) => a + b, 0);

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white">
      <div className="max-w-3xl mx-auto px-4 py-8">
        <Link href="/admin/dashboard" className="inline-flex items-center gap-2 text-sm text-[#888] hover:text-white mb-6">
          <ArrowLeft className="h-4 w-4" /> Admin
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
          <h1 className="text-2xl font-bold">Melori Brain</h1>
          <div className="flex gap-2">
            <button
              onClick={() => post({ action: "sync" }, "Catalog synced.")}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-sm hover:border-white/40"
            >
              <RefreshCw className="h-4 w-4" /> Sync now
            </button>
            <button
              onClick={() => setDraft({ ...EMPTY })}
              className="inline-flex items-center gap-2 rounded-full bg-[#c9a96e] px-4 py-2 text-sm font-semibold text-black"
            >
              <Plus className="h-4 w-4" /> Add fact
            </button>
          </div>
        </div>
        <p className="text-sm text-[#888] mb-6">
          {total} checked facts answer questions on <Link href="/ask" className="text-[#c9a96e] hover:underline">/ask</Link>.
          The catalog syncs itself every night. Your own facts need your yes.
        </p>

        {notice && <p className="mb-4 text-sm text-emerald-300">{notice}</p>}
        {error && <p className="mb-4 text-sm text-red-400">{error}</p>}

        {draft && (
          <div className="mb-8 rounded-xl border border-[#c9a96e]/40 bg-[#c9a96e]/[0.04] p-4 grid gap-3">
            <div className="flex items-center justify-between">
              <p className="font-semibold">{draft.id ? "Edit fact" : "New fact"}</p>
              <button onClick={() => setDraft(null)} aria-label="Close" className="text-[#888] hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <select className={field} value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as BrainKind })}>
              {BRAIN_KINDS.map((k) => (
                <option key={k} value={k}>
                  {kindLabel(k)}
                </option>
              ))}
            </select>
            <input className={field} placeholder="Title (the question or name)" value={draft.title} maxLength={200} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            <textarea className={field} rows={4} placeholder="The fact, exactly as it should be told" value={draft.body} maxLength={2000} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
            <input className={field} placeholder="Who or what it's about (optional)" value={draft.subject} maxLength={200} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} />
            <input className={field} placeholder="Melori link, e.g. /artists/karl-ray (optional)" value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} />
            <input className={field} placeholder="Source" value={draft.source_label} maxLength={200} onChange={(e) => setDraft({ ...draft, source_label: e.target.value })} />
            <button
              onClick={saveDraft}
              disabled={saving || !draft.title.trim() || !draft.body.trim()}
              className="rounded-full bg-[#c9a96e] px-4 py-2 font-semibold text-black disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save as verified"}
            </button>
          </div>
        )}

        {loading ? (
          <p className="text-[#888]">Loading…</p>
        ) : (
          <>
            <Section title="Waiting for your yes" empty="Nothing to check. Good.">
              {review.map((f) => (
                <FactCard key={f.id} f={f}>
                  <Btn onClick={() => post({ action: "verify", ids: [f.id] }, "Verified.")} icon={<Check className="h-4 w-4" />} label="True" />
                  {f.origin === "manual" && (
                    <Btn onClick={() => setDraft(toDraft(f))} label="Edit" />
                  )}
                  <Btn
                    onClick={() => post({ action: f.origin === "manual" ? "retire" : "hide", ids: [f.id] }, "Removed from answers.")}
                    icon={<Trash2 className="h-4 w-4" />}
                    label="Not true"
                  />
                </FactCard>
              ))}
            </Section>

            <Section title="Questions with no answer yet" empty="No open questions.">
              {questions.map((q) => (
                <li key={q.id} className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
                  <p className="mb-2">&ldquo;{q.question}&rdquo;</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#888]">
                    <span>
                      Asked {q.ask_count} {q.ask_count === 1 ? "time" : "times"} · {new Date(q.last_asked_at).toLocaleDateString()}
                    </span>
                    <span className="flex gap-3">
                      <Btn
                        onClick={() => {
                          setDraft({ ...EMPTY, title: q.question });
                          post({ action: "question", ids: [q.id], status: "done" });
                        }}
                        icon={<Plus className="h-4 w-4" />}
                        label="Answer it"
                      />
                      <Btn onClick={() => post({ action: "question", ids: [q.id], status: "ignored" })} label="Ignore" />
                    </span>
                  </div>
                </li>
              ))}
            </Section>

            <Section title="Your facts" empty="None yet. Tap Add fact.">
              {manual.map((f) => (
                <FactCard key={f.id} f={f}>
                  <Btn onClick={() => setDraft(toDraft(f))} label="Edit" />
                  <Btn onClick={() => post({ action: "verify", ids: [f.id] }, "Re-checked.")} icon={<Check className="h-4 w-4" />} label="Still true" />
                  <Btn onClick={() => post({ action: "retire", ids: [f.id] }, "Removed.")} icon={<EyeOff className="h-4 w-4" />} label="Remove" />
                </FactCard>
              ))}
            </Section>
          </>
        )}
      </div>
    </div>
  );
}

function toDraft(f: Fact): Draft {
  return {
    id: f.id,
    kind: f.kind,
    title: f.title,
    subject: f.subject ?? "",
    body: f.body,
    url: f.url ?? "",
    source_label: f.source_label,
  };
}

function Section({ title, empty, children }: { title: string; empty: string; children: React.ReactNode[] }) {
  return (
    <section className="mb-8">
      <h2 className="text-lg font-semibold mb-3">
        {title} <span className="text-[#888] font-normal">({children.length})</span>
      </h2>
      {children.length === 0 ? <p className="text-[#888] text-sm">{empty}</p> : <ul className="grid gap-3">{children}</ul>}
    </section>
  );
}

function FactCard({ f, children }: { f: Fact; children: React.ReactNode }) {
  return (
    <li className={`rounded-xl border p-4 ${f.status === "stale" ? "border-amber-400/40" : "border-white/10"} bg-white/[0.02]`}>
      <p className="text-xs uppercase tracking-wide text-[#c9a96e] mb-1">
        {kindLabel(f.kind)}
        {f.status === "stale" ? " · not checked in 6 months" : ""}
        {f.origin === "catalog_sync" ? " · from the catalog" : ""}
      </p>
      <p className="font-semibold mb-1">{f.title}</p>
      <p className="text-white/80 whitespace-pre-wrap mb-3">{f.body}</p>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#888]">
        <span>
          {f.source_label}
          {checkedLabel(f.last_checked_at) ? ` · ${checkedLabel(f.last_checked_at)}` : ""}
        </span>
        <span className="flex gap-3">{children}</span>
      </div>
    </li>
  );
}

function Btn({ onClick, label, icon }: { onClick: () => void; label: string; icon?: React.ReactNode }) {
  return (
    <button onClick={onClick} className="inline-flex items-center gap-1 hover:text-white">
      {icon}
      {label}
    </button>
  );
}
