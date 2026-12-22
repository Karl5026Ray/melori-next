"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { authFetch } from "@/lib/authClient";
import { isManaging, readManagerSession } from "@/lib/managedAccounts";
import { openManagedAccount } from "@/lib/managedAccountsClient";
import { supabase } from "@/lib/supabase";

// /my-artists — one sign-in for every artist you run (Karl, 22 Dec 2026).

type Artist = {
  id: string;
  name: string;
  username: string | null;
  avatarUrl: string | null;
  hasBio: boolean;
  pageSlug: string | null;
  pageLive: boolean;
};

const todo = (a: Artist): string[] =>
  [!a.avatarUrl && "photo", !a.hasBio && "bio"].filter((v): v is string => Boolean(v));

export default function MyArtistsPage() {
  const [artists, setArtists] = useState<Artist[] | null>(null);
  const [me, setMe] = useState<{ name: string; admin: boolean } | null>(null);
  const [managing, setManaging] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [newName, setNewName] = useState("");

  const load = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user;
    if (!user) {
      window.location.replace("/social/auth?next=/my-artists");
      return;
    }
    if (isManaging(readManagerSession(), user.id)) {
      setManaging(true);
      setArtists([]);
      return;
    }
    const [{ data: profile }, res] = await Promise.all([
      supabase.from("profiles").select("display_name, username, role").eq("id", user.id).maybeSingle(),
      authFetch("/api/my-artists"),
    ]);
    setMe({
      name: profile?.display_name || profile?.username || "my account",
      admin: profile?.role === "admin",
    });
    const body = (await res.json().catch(() => ({}))) as { artists?: Artist[]; error?: string };
    setArtists(body.artists ?? []);
    if (!res.ok) setError(body.error ?? "Could not load your artists.");
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const open = async (artist: Artist) => {
    setBusy(artist.id);
    setError("");
    const problem = await openManagedAccount(artist.id, me?.name ?? "my account").catch(
      () => "Could not open that account. Check your connection.",
    );
    // On success the page is already leaving.
    if (problem) {
      setError(problem);
      setBusy(null);
    }
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("new");
    setError("");
    try {
      const res = await authFetch("/api/my-artists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) setError(body.error ?? "Could not create the account.");
      else {
        setNewName("");
        await load();
      }
    } catch {
      setError("Could not create the account. Check your connection.");
    }
    setBusy(null);
  };

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-bold">My Artists</h1>
      <p className="mt-2 text-text-secondary">
        Tap an artist to open their account. Change their page, photos and music, then tap Back at
        the top of the screen.
      </p>

      {error && (
        <p role="alert" className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-red-300">
          {error}
        </p>
      )}

      {managing ? (
        <p className="mt-6">You&apos;re inside an artist&apos;s account. Tap Back at the top first.</p>
      ) : artists === null ? (
        <p className="mt-6 text-text-secondary">Loading…</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {artists.map((a) => (
            <li key={a.id} className="rounded-2xl border border-brand-border bg-white/[0.02] p-4">
              <div className="flex items-center gap-4">
                {a.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.avatarUrl} alt="" className="h-14 w-14 shrink-0 rounded-full object-cover" />
                ) : (
                  <span aria-hidden className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white/10 text-xl font-bold">
                    {a.name.charAt(0)}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{a.name}</p>
                  <p className="truncate text-sm text-text-secondary">
                    {todo(a).length ? `Needs a ${todo(a).join(" and a ")}` : `@${a.username}`}
                  </p>
                  {a.pageLive && a.pageSlug ? (
                    <Link href={`/artists/${a.pageSlug}`} className="text-sm text-brand-primary underline">
                      See public page
                    </Link>
                  ) : (
                    <p className="text-sm text-text-secondary">Artist page goes live with their first song</p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void open(a)}
                  aria-label={`Open ${a.name}'s account`}
                  className="min-h-11 shrink-0 rounded-full bg-brand-primary px-5 font-semibold text-black disabled:opacity-50"
                >
                  {busy === a.id ? "Opening…" : "Open"}
                </button>
              </div>
            </li>
          ))}
          {!artists.length && !error && <li className="text-text-secondary">No artists linked to you yet.</li>}
        </ul>
      )}

      {me?.admin && !managing && (
        <form onSubmit={add} className="mt-8 rounded-2xl border border-brand-border p-4">
          <label htmlFor="new-artist" className="font-semibold">
            Add an artist
          </label>
          <div className="mt-3 flex gap-3">
            <input
              id="new-artist"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              maxLength={60}
              placeholder="Artist name"
              className="min-h-11 min-w-0 flex-1 rounded-lg border border-brand-border bg-black/30 px-3"
            />
            <button
              type="submit"
              disabled={busy !== null || !newName.trim()}
              className="min-h-11 shrink-0 rounded-full border border-brand-primary px-5 font-semibold text-brand-primary disabled:opacity-50"
            >
              {busy === "new" ? "Adding…" : "Add"}
            </button>
          </div>
          <p className="mt-2 text-sm text-text-secondary">
            Makes their Melori account. Mail for it goes to your own Gmail.
          </p>
        </form>
      )}
    </div>
  );
}
