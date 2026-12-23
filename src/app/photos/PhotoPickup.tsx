"use client";

import { useCallback, useEffect, useState } from "react";
import { PHOTO_PHONE_DISPLAY } from "@/lib/karlray";

interface Photo {
  id: string;
  number: number;
  name: string;
  canDownload: boolean;
  url: string | null;
}
interface Album {
  student: string;
  school: string;
  expiresAt: string;
  photos: Photo[];
}

export default function PhotoPickup() {
  const [album, setAlbum] = useState<Album | null>(null);
  const [checking, setChecking] = useState(true);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/photos", { cache: "no-store" });
    const body = await res.json().catch(() => ({}));
    if (res.ok) setAlbum(body as Album);
    else {
      setAlbum(null);
      if (res.status !== 401) setError(body.error ?? "Something went wrong. Try again.");
    }
    return res.ok;
  }, []);

  useEffect(() => {
    // The QR code on the slip carries the code after "#", which browsers never
    // send to a server. Take it out of the address bar once it is in the box.
    const fromLink = decodeURIComponent(window.location.hash.slice(1)).slice(0, 20);
    if (fromLink) {
      setCode(fromLink);
      window.history.replaceState(null, "", window.location.pathname);
      setChecking(false);
      return;
    }
    load()
      .catch(() => setError("Check your connection and try again."))
      .finally(() => setChecking(false));
  }, [load]);

  async function open(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy("open");
    setError("");
    try {
      const res = await fetch("/api/photos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) setError(body.error ?? "Something went wrong. Try again.");
      else if (!(await load())) setError("Your browser blocked the cookie this page needs. Allow cookies and try again.");
    } catch {
      setError("Check your connection and try again.");
    }
    setBusy("");
  }

  async function download(photo: Photo) {
    if (busy) return;
    setBusy(photo.id);
    setError("");
    try {
      const res = await fetch(`/api/photos/${photo.id}`, { cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body.url) window.location.assign(body.url as string);
      else {
        setError(body.error ?? "Couldn't prepare the download. Try again.");
        if (res.status === 401) setAlbum(null);
      }
    } catch {
      setError("Check your connection and try again.");
    }
    setBusy("");
  }

  async function close() {
    await fetch("/api/photos", { method: "DELETE" }).catch(() => {});
    setAlbum(null);
    setCode("");
    setError("");
  }

  const ready = album?.photos.filter((p) => p.canDownload).length ?? 0;

  return (
    <main className="min-h-screen bg-brand-background px-4 py-10 text-text-primary sm:px-6">
      <div className="mx-auto max-w-5xl">
        <p className="font-semibold text-brand-primary">Karl Ray Photography</p>
        {error && (
          <p role="alert" className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-300">
            {error}
          </p>
        )}
        {checking ? (
          <p className="mt-6">Loading…</p>
        ) : !album ? (
          <form onSubmit={open} className="mt-2 max-w-md">
            <h1 className="text-3xl font-bold">Get your school photos</h1>
            <label htmlFor="code" className="mt-5 block text-lg">
              Enter the code from your photo slip
            </label>
            <input
              id="code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={20}
              required
              placeholder="ABCDE-FGHJK"
              className="mt-2 w-full rounded-xl border border-brand-border bg-brand-surface px-4 py-3 text-2xl uppercase tracking-widest"
            />
            <button
              type="submit"
              disabled={busy === "open"}
              className="mt-4 w-full rounded-full bg-brand-primary px-6 py-3.5 text-lg font-semibold text-white disabled:opacity-60"
            >
              {busy === "open" ? "Opening…" : "See my photos"}
            </button>
          </form>
        ) : (
          <>
            <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
              <h1 className="text-3xl font-bold">{album.student}</h1>
              <button type="button" onClick={close} className="min-h-11 rounded-full border border-brand-border px-5">
                Done
              </button>
            </div>
            <p className="mt-1 text-text-secondary">
              {album.school} · Available until{" "}
              {new Date(album.expiresAt).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })}
            </p>
            <p className="mt-4 text-lg">
              {!album.photos.length
                ? "Your photos aren't ready yet. Please check back soon."
                : ready === album.photos.length
                  ? "Tap Download to save each photo. The downloaded photo has no watermark."
                  : "These are your proofs. Tell us the photo numbers you want. Photos you've paid for show a Download button."}
            </p>
            <ul className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {album.photos.map((p) => (
                <li key={p.id} className="overflow-hidden rounded-xl border border-brand-border bg-brand-surface">
                  {p.url && (
                    // Private, short-lived link: never through the shared image cache.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.url} alt={`Photo ${p.name}`} loading="lazy" className="aspect-[4/5] w-full bg-black object-contain" />
                  )}
                  <div className="flex min-h-[76px] items-center justify-between gap-3 p-4">
                    <span className="text-lg font-semibold">Photo {p.name}</span>
                    {p.canDownload && (
                      <button
                        type="button"
                        onClick={() => download(p)}
                        disabled={!!busy}
                        className="min-h-11 rounded-full bg-brand-primary px-5 font-semibold text-white disabled:opacity-60"
                      >
                        {busy === p.id ? "Preparing…" : "Download"}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="mt-8 text-text-secondary">Need help? Call Karl Ray Photography at {PHOTO_PHONE_DISPLAY}.</p>
      </div>
    </main>
  );
}
