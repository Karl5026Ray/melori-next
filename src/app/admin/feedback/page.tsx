"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Archive, ArrowLeft, Copy, MailOpen, RefreshCw } from "lucide-react";
import { authFetch } from "@/lib/authClient";
import { stars, summarize, type FeedbackStatus } from "@/lib/feedback";

type Row = {
  id: string;
  created_at: string;
  name: string | null;
  email: string | null;
  comment: string | null;
  rating: number | null;
  platform: "web" | "android" | "ios";
  page: string | null;
  source: string | null;
  username: string | null;
  status: FeedbackStatus;
};

const SHARE_URL = "https://melorimusic.org/feedback";

// Same gate as /admin/android-testers: the proxy checks the admin_session
// cookie for the page, and /api/admin/feedback requires profiles.role ===
// 'admin' via the forwarded Supabase token (authFetch).
export default function AdminFeedbackPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch("/api/admin/feedback", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        setError("This page needs your Melori member login on an admin account. Sign in at /login, then reload.");
        setRows([]);
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? "Could not load feedback.");
      setRows(data.items ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load feedback.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const summary = useMemo(() => summarize(rows.filter((r) => r.status !== "archived")), [rows]);
  const visible = rows.filter((r) => showArchived || r.status !== "archived");

  async function setStatus(ids: string[], status: FeedbackStatus) {
    if (!ids.length) return;
    const res = await authFetch("/api/admin/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids, status }),
    });
    if (res.ok) setRows((rs) => rs.map((r) => (ids.includes(r.id) ? { ...r, status } : r)));
    else setError("Could not update.");
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(SHARE_URL);
      setNotice("Link copied. Share it anywhere.");
    } catch {
      setNotice(SHARE_URL);
    }
  }

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white">
      <div className="max-w-4xl mx-auto px-4 py-8">
        <Link href="/admin/dashboard" className="inline-flex items-center gap-2 text-sm text-[#888] hover:text-white mb-6">
          <ArrowLeft className="h-4 w-4" /> Admin
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <h1 className="text-2xl font-bold">Feedback &amp; ratings</h1>
          <div className="flex gap-2">
            <button onClick={copyLink} className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-sm hover:border-[#c9a96e]/60">
              <Copy className="h-4 w-4" /> Copy share link
            </button>
            <button onClick={load} className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-sm hover:border-white/40">
              <RefreshCw className="h-4 w-4" /> Refresh
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 mb-6">
          <Stat label="Average" value={summary.average != null ? `${summary.average} ★` : "—"} />
          <Stat label="Ratings" value={String(summary.rated)} />
          <Stat label="Unread" value={String(summary.unread)} />
        </div>

        {notice && <p className="mb-4 text-sm text-emerald-300">{notice}</p>}
        {error && <p className="mb-4 text-sm text-red-400">{error}</p>}

        <div className="flex items-center justify-between mb-3 text-sm text-[#888]">
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
            Show archived
          </label>
          {summary.unread > 0 && (
            <button
              onClick={() => setStatus(rows.filter((r) => r.status === "new").map((r) => r.id), "read")}
              className="hover:text-white"
            >
              Mark all read
            </button>
          )}
        </div>

        {loading ? (
          <p className="text-[#888]">Loading…</p>
        ) : visible.length === 0 ? (
          <p className="text-[#888]">No feedback yet. Share {SHARE_URL} with your testers.</p>
        ) : (
          <ul className="grid gap-3">
            {visible.map((r) => (
              <li
                key={r.id}
                className={`rounded-xl border p-4 ${r.status === "new" ? "border-[#c9a96e]/40 bg-[#c9a96e]/[0.04]" : "border-white/10 bg-white/[0.02]"}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <span className="text-[#c9a96e] text-lg tracking-wider">{stars(r.rating)}</span>
                  <span className="text-xs text-[#888]">
                    {new Date(r.created_at).toLocaleString()} · {r.platform}
                    {r.page ? ` · ${r.page}` : ""}
                  </span>
                </div>
                {r.comment && <p className="whitespace-pre-wrap mb-2">{r.comment}</p>}
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#888]">
                  <span>
                    {r.username ? `@${r.username}` : r.name ?? "Anonymous"}
                    {r.email && (
                      <>
                        {" · "}
                        <a href={`mailto:${r.email}?subject=Your Melori feedback`} className="text-[#c9a96e] hover:underline">
                          {r.email}
                        </a>
                      </>
                    )}
                  </span>
                  <span className="flex gap-3">
                    {r.status === "new" && (
                      <button onClick={() => setStatus([r.id], "read")} className="inline-flex items-center gap-1 hover:text-white">
                        <MailOpen className="h-4 w-4" /> Read
                      </button>
                    )}
                    {r.status !== "archived" ? (
                      <button onClick={() => setStatus([r.id], "archived")} className="inline-flex items-center gap-1 hover:text-white">
                        <Archive className="h-4 w-4" /> Archive
                      </button>
                    ) : (
                      <button onClick={() => setStatus([r.id], "read")} className="hover:text-white">
                        Restore
                      </button>
                    )}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
      <p className="text-xs uppercase tracking-wide text-[#888]">{label}</p>
      <p className="text-xl font-semibold mt-1">{value}</p>
    </div>
  );
}
