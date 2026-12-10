"use client";

// The Drop: new songs, event flyers and new videos from MM Talent.
// Songs link to a release already on Melori, videos are YouTube links (and also
// land in Melori Mirror), and only flyers are uploads.

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { authFetch } from "@/lib/authClient";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/social/providers/AuthProvider";
import { DropCard } from "@/components/social/talent/DropCard";
import { DROP_META, type TalentDrop } from "@/components/social/talent/types";
import { CopyLinkButton } from "@/components/CopyLinkButton";

type Kind = TalentDrop["kind"];
type Filter = "all" | Kind;
const KINDS: Kind[] = ["song", "event", "video"];

const input =
  "h-11 w-full rounded-xl border border-melori-border bg-black px-3 text-sm text-melori-text placeholder:text-melori-muted";

type MySong = { key: string; title: string; artist: string | null; cover: string | null; path: string; url: string };

// Your own published songs, one tap to fill the song form (Karl, 10 Dec 2026:
// "needs to be easier"). Copy link sends the same link anywhere else.
function MySongs({ onPick, picked }: { onPick: (s: MySong) => void; picked: string | null }) {
  const [songs, setSongs] = useState<MySong[] | null>(null);
  useEffect(() => {
    let active = true;
    authFetch("/api/social/talent/my-songs", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { songs: [] }))
      .then((d: { songs?: MySong[] }) => active && setSongs(d.songs ?? []))
      .catch(() => active && setSongs([]));
    return () => {
      active = false;
    };
  }, []);
  if (!songs) return <p className="text-xs text-melori-muted">Loading your songs…</p>;
  if (!songs.length)
    return (
      <p className="text-xs text-melori-muted">
        No published songs yet. Play any song on Melori and tap its share button to copy the link, then paste it below.
      </p>
    );
  return (
    <div>
      <p className="mb-1.5 text-sm">Pick one of your songs</p>
      <ul className="flex max-h-56 flex-col gap-1.5 overflow-y-auto">
        {songs.map((s) => (
          <li
            key={s.key}
            className={`flex items-center gap-2 rounded-xl border p-2 ${
              picked === s.key ? "border-[#FF7A1A]" : "border-melori-border"
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.cover || "/favicon.png"} alt="" className="h-10 w-10 shrink-0 rounded-md object-cover" />
            <span className="min-w-0 flex-1 truncate text-sm">{s.title}</span>
            <CopyLinkButton url={s.url} label="Copy" />
            <button
              type="button"
              onClick={() => onPick(s)}
              className="rounded-full bg-[#FF7A1A] px-3 py-1.5 text-xs font-semibold text-black"
            >
              {picked === s.key ? "Picked" : "Use"}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Composer({ kind, onDone, onCancel }: { kind: Kind; onDone: (d: TalentDrop) => void; onCancel: () => void }) {
  const [f, setF] = useState<Record<string, string>>({});
  const [flyer, setFlyer] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      let flyer_path: string | undefined;
      if (kind === "event") {
        if (!flyer) throw new Error("Add the flyer image");
        const r = await authFetch("/api/social/talent/flyer-upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filename: flyer.name, contentType: flyer.type }),
        });
        const u = await r.json();
        if (!r.ok) throw new Error(u.error || "Upload failed");
        const { error: upErr } = await supabase.storage
          .from(u.bucket)
          .uploadToSignedUrl(u.path, u.token, flyer, { contentType: flyer.type });
        if (upErr) throw new Error(upErr.message);
        flyer_path = u.path;
      }
      const r = await authFetch("/api/social/talent/drops", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, ...f, flyer_path }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Could not post");
      onDone(j.drop);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const meta = DROP_META[kind];
  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-2xl border bg-melori-surface p-4" style={{ borderColor: meta.color }}>
      <p className="text-[11px] font-bold tracking-widest" style={{ color: meta.color }}>{meta.tag}</p>
      {kind === "song" && (
        <>
          <MySongs
            picked={picked}
            onPick={(s) => {
              setPicked(s.key);
              setF((p) => ({ ...p, title: s.title, link: s.url }));
            }}
          />
          <label className="text-sm">Song title<input required maxLength={120} className={input} value={f.title ?? ""} onChange={set("title")} /></label>
          <label className="text-sm">
            Link to it on Melori
            <input
              required
              className={input}
              placeholder="Paste a song link, e.g. melorimusic.org/music/…"
              value={f.link ?? ""}
              onChange={(e) => {
                setPicked(null);
                set("link")(e);
              }}
            />
          </label>
        </>
      )}
      {kind === "event" && (
        <>
          <label className="text-sm">
            Flyer (JPG, PNG or WebP)
            <input
              required
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="mt-1 block w-full text-sm"
              onChange={(e) => setFlyer(e.target.files?.[0] ?? null)}
            />
          </label>
          <label className="text-sm">Event name<input required maxLength={120} className={input} onChange={set("title")} /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-sm">Date<input required type="date" className={input} onChange={set("event_date")} /></label>
            <label className="text-sm">Time<input maxLength={40} className={input} placeholder="8 PM" onChange={set("event_time")} /></label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-sm">Venue<input maxLength={120} className={input} onChange={set("venue")} /></label>
            <label className="text-sm">City<input maxLength={80} className={input} onChange={set("city")} /></label>
          </div>
        </>
      )}
      {kind === "video" && (
        <>
          <label className="text-sm">
            YouTube link
            <input required className={input} placeholder="youtube.com/watch?v=…" onChange={set("youtube")} />
          </label>
          <label className="text-sm">Title (optional)<input maxLength={120} className={input} onChange={set("title")} /></label>
        </>
      )}
      <label className="text-sm">
        Say something (optional)
        <textarea maxLength={500} rows={2} className={`${input} h-auto py-2`} onChange={set("body")} />
      </label>
      {error && <p className="text-sm text-red-400">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="h-11 rounded-full px-5 text-sm font-semibold text-black disabled:opacity-60" style={{ background: meta.color }}>
          {busy ? "Posting…" : "Post"}
        </button>
        <button type="button" onClick={onCancel} className="h-11 rounded-full px-4 text-sm text-melori-muted">
          Cancel
        </button>
      </div>
      <p className="text-xs text-melori-muted">
        {kind === "event" ? "Event posts come down the day after the event." : "Drops stay up 3 weeks."}
        {kind === "video" ? " Your video also shows in Melori Mirror." : ""}
      </p>
    </form>
  );
}

function DropPage() {
  const { user } = useAuth();
  const params = useSearchParams();
  const [drops, setDrops] = useState<TalentDrop[]>([]);
  const [hasBadge, setHasBadge] = useState<boolean | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [composing, setComposing] = useState<Kind | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const n = params.get("new");
    if (n && (KINDS as string[]).includes(n)) setComposing(n as Kind);
  }, [params]);

  const load = useCallback(async () => {
    const q = filter === "all" ? "" : `?kind=${filter}`;
    const r = await authFetch(`/api/social/talent/drops${q}`);
    const j = await r.json().catch(() => ({}));
    setDrops(j.drops ?? []);
    setLoading(false);
  }, [filter]);

  useEffect(() => {
    if (!user) return;
    load();
    authFetch("/api/social/talent/roles")
      .then((r) => r.json())
      .then((j) => setHasBadge(Array.isArray(j.roles) && j.roles.length > 0))
      .catch(() => setHasBadge(false));
  }, [user, load]);

  const remove = async (id: string) => {
    const r = await authFetch(`/api/social/talent/drops?id=${id}`, { method: "DELETE" });
    if (r.ok) setDrops((p) => p.filter((d) => d.id !== id));
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="text-melori-muted">Sign in to see The Drop.</p>
        <Link href="/social/auth" className="mt-6 inline-flex h-11 items-center rounded-full bg-[#FF7A1A] px-6 font-semibold text-black">
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-6">
      <header>
        <Link href="/social/talent" className="inline-flex h-11 items-center text-sm font-semibold text-melori-muted">← MM Talent</Link>
        <h1 className="text-3xl font-bold">The Drop</h1>
        <p className="mt-1 text-sm text-melori-muted">New songs, upcoming shows and fresh videos from the MM Talent crew.</p>
      </header>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Drop something</h2>
          {hasBadge === false && (
            <Link href="/social/talent/claim" className="inline-flex h-11 items-center text-sm font-semibold text-[#FF7A1A]">
              No badge yet? Pick one
            </Link>
          )}
        </div>
        {composing && hasBadge ? (
          <Composer
            kind={composing}
            onCancel={() => setComposing(null)}
            onDone={(d) => {
              setComposing(null);
              setDrops((p) => [d, ...p]);
            }}
          />
        ) : (
          <div className="grid grid-cols-3 gap-2.5">
            {KINDS.map((k) => (
              <button
                key={k}
                type="button"
                disabled={!hasBadge}
                onClick={() => setComposing(k)}
                className="flex flex-col items-center gap-2.5 rounded-2xl border border-melori-border bg-melori-surface px-2 py-4 text-[13px] font-semibold disabled:opacity-50"
              >
                <span className="h-12 w-12 rounded-full" style={{ background: DROP_META[k].color }} aria-hidden="true" />
                {DROP_META[k].label}
              </button>
            ))}
          </div>
        )}
      </section>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter drops">
        {(["all", ...KINDS] as Filter[]).map((k) => {
          const on = filter === k;
          return (
            <button
              key={k}
              type="button"
              aria-pressed={on}
              onClick={() => setFilter(k)}
              className={`h-11 rounded-full border px-4 text-sm font-semibold ${
                on ? "border-melori-text bg-melori-text text-black" : "border-melori-border bg-melori-surface"
              }`}
            >
              {k === "all" ? "All" : k === "song" ? "Songs" : k === "event" ? "Events" : "Videos"}
            </button>
          );
        })}
      </div>

      {loading ? (
        <p className="text-sm text-melori-muted">Loading…</p>
      ) : drops.length === 0 ? (
        <p className="text-sm text-melori-muted">Nothing here yet.</p>
      ) : (
        drops.map((d) => <DropCard key={d.id} drop={d} mine={d.author?.id === user.id} onDelete={remove} />)
      )}
    </div>
  );
}

export default function DropRoute() {
  return (
    <Suspense fallback={null}>
      <DropPage />
    </Suspense>
  );
}
