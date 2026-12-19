"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, RefreshCw } from "lucide-react";
import { authFetch } from "@/lib/authClient";

type Row = {
  email: string | null;
  name: string | null;
  phone: string | null;
  source: string | null;
  consent_email: boolean;
  consent_sms: boolean;
  created_at: string;
};

// Karl's contact list (Karl + Tyrone brief, 18 Dec 2026): the /books free-gift
// emails land in public.contact_signups, but nothing showed them to him. Same
// gate as /admin/feedback (admin_session cookie for the page, profiles.role ===
// 'admin' on the API via authFetch).
export default function AdminContactsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch("/api/admin/contacts", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        setError("This page needs your Melori member login on an admin account. Sign in, then reload.");
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? "Could not load contacts.");
      setRows(data.items ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load contacts.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const gifts = useMemo(() => rows.filter((r) => r.source?.startsWith("gift:")).length, [rows]);

  async function downloadCsv() {
    const res = await authFetch("/api/admin/contacts?format=csv", { cache: "no-store" });
    if (!res.ok) {
      setError("Could not download the list.");
      return;
    }
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = `melori-contacts-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white">
      <div className="max-w-4xl mx-auto px-4 py-8">
        <Link href="/admin/dashboard" className="inline-flex items-center gap-2 text-sm text-[#888] hover:text-white mb-6">
          <ArrowLeft className="h-4 w-4" /> Admin
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <h1 className="text-2xl font-bold">Contacts</h1>
          <div className="flex gap-2">
            <button onClick={downloadCsv} className="inline-flex items-center gap-2 rounded-full bg-[#c9a96e] px-4 py-2 text-sm font-semibold text-black">
              <Download className="h-4 w-4" /> Download CSV
            </button>
            <button onClick={load} className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-sm hover:border-white/40">
              <RefreshCw className="h-4 w-4" /> Refresh
            </button>
          </div>
        </div>
        <p className="text-sm text-[#888] mb-6">
          {rows.length} contacts · {gifts} from the free-gift form on /books. Email blasts go to everyone who agreed to email.
        </p>
        {error && <p className="mb-4 text-sm text-red-400">{error}</p>}
        {loading ? (
          <p className="text-[#888]">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="text-[#888]">No contacts yet.</p>
        ) : (
          <ul className="grid gap-2">
            {rows.map((r, i) => (
              <li key={`${r.email ?? r.phone}-${i}`} className="rounded-xl border border-white/10 bg-white/[0.02] p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">
                    {r.email ?? r.phone ?? "—"}
                    {r.name ? <span className="text-[#888]"> · {r.name}</span> : null}
                  </span>
                  <span className="text-xs text-[#888]">{new Date(r.created_at).toLocaleDateString()}</span>
                </div>
                <p className="mt-1 text-xs text-[#888]">
                  {r.source ?? "unknown"}
                  {r.consent_email ? " · email OK" : ""}
                  {r.consent_sms ? " · texts OK" : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
