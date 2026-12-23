"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import QRCode from "qrcode";
import { authFetch } from "@/lib/authClient";
import { PHOTO_PHONE_DISPLAY } from "@/lib/karlray";
import { groupByStudent, type StudentFolder } from "./sortedFolder";

type Status = "hidden" | "proof" | "download";
interface Album {
  id: string;
  school: string;
  student: string;
  grade: string;
  teacher: string;
  code: string;
  is_active: boolean;
  expires_at: string;
  last_opened_at: string | null;
  counts: Record<Status, number>;
}
interface Photo {
  id: string;
  filename: string;
  status: Status;
  download_count: number;
  thumbUrl: string | null;
}

const LABEL: Record<Status, string> = { hidden: "Hidden", proof: "Proof", download: "Download" };
const STATUSES = Object.keys(LABEL) as Status[];
const show = (code: string) => `${code.slice(0, 5)}-${code.slice(5)}`;
const pickupUrl = (code: string) => `https://melori.org/photos#${show(code)}`;
const btn = "min-h-11 rounded-full border border-brand-border px-4 disabled:opacity-50";
const field = "w-full rounded-xl border border-brand-border bg-brand-background px-4 py-3";

async function call<T>(url: string, method = "GET", body?: unknown): Promise<T> {
  const res = await authFetch(url, {
    method,
    ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Something went wrong. Try again.");
  return data as T;
}
const message = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong. Try again.");

export default function SchoolPhotosClient() {
  const [albums, setAlbums] = useState<Album[] | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [school, setSchool] = useState("");
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState("");
  const [slips, setSlips] = useState<{ album: Album; qr: string }[]>([]);
  // upload
  const [name, setName] = useState("");
  const [days, setDays] = useState("60");
  const [picked, setPicked] = useState<StudentFolder[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const load = useCallback(async () => {
    try {
      setAlbums((await call<{ albums: Album[] }>("/api/studio/school/albums")).albums);
      setError("");
    } catch (err) {
      setError(message(err));
      setAlbums((a) => a ?? []);
    }
  }, []);
  useEffect(() => void load(), [load]);

  const schools = useMemo(() => [...new Set((albums ?? []).map((a) => a.school))].sort(), [albums]);
  const current = schools.includes(school) ? school : (schools[0] ?? "");
  const list = useMemo(
    () =>
      (albums ?? [])
        .filter((a) => a.school === current && `${a.student} ${a.grade} ${a.teacher}`.toLowerCase().includes(search.toLowerCase()))
        .sort((a, b) => a.grade.localeCompare(b.grade, undefined, { numeric: true }) || a.teacher.localeCompare(b.teacher) || a.student.localeCompare(b.student)),
    [albums, current, search],
  );

  async function pick(files: FileList | null) {
    const all = Array.from(files ?? []);
    const log = all.find((f) => f.name === "Image-Log.csv");
    const groups = groupByStudent(all, log ? await log.text() : null);
    setPicked(groups);
    setNote(groups.length ? "" : "No student folders found. Pick the folder that starts with \"Sorted-\".");
  }

  async function upload() {
    const total = picked.reduce((n, g) => n + g.files.length, 0);
    let done = 0;
    let failed = 0;
    setError("");
    setNote("");
    setProgress({ done, total });
    const left: StudentFolder[] = [];
    const work = picked.map((g) => ({ ...g }));
    const student = async (g: StudentFolder) => {
      const missed: File[] = [];
      let albumId = "";
      try {
        const { album } = await call<{ album: { id: string } }>("/api/studio/school/albums", "POST", {
          school: name.trim(), folder: g.folder, student: g.student, grade: g.grade, teacher: g.teacher, days: Number(days),
        });
        albumId = album.id;
      } catch (err) {
        setError(message(err));
      }
      for (const file of g.files) {
        try {
          if (!albumId) throw new Error("no folder");
          const slot = await call<{ photoId: string; uploadUrl?: string; done?: boolean }>(`/api/studio/school/albums/${albumId}/photos`, "POST", { filename: file.name });
          if (!slot.done && slot.uploadUrl) {
            const put = await fetch(slot.uploadUrl, { method: "PUT", headers: { "Content-Type": "image/jpeg" }, body: file });
            if (!put.ok) throw new Error("upload failed");
            await call(`/api/studio/school/photos/${slot.photoId}/finalize`, "POST");
          }
        } catch {
          missed.push(file);
          failed += 1;
        }
        done += 1;
        setProgress({ done, total });
      }
      if (missed.length) left.push({ ...g, files: missed });
    };
    await Promise.all(Array.from({ length: 3 }, async () => {
      for (let g = work.shift(); g; g = work.shift()) await student(g);
    }));
    setProgress(null);
    setPicked(left);
    setSchool(name.trim());
    setNote(failed ? `${total - failed} photos uploaded. ${failed} didn't make it. Tap Upload to try those again.` : `All ${total} photos uploaded. They're hidden until you make them available.`);
    await load();
  }

  async function printSlips(which: Album[]) {
    setSlips(await Promise.all(which.map(async (album) => ({ album, qr: await QRCode.toDataURL(pickupUrl(album.code), { width: 360, margin: 2 }) }))));
  }
  useEffect(() => {
    if (!slips.length) return;
    const clear = () => setSlips([]);
    window.addEventListener("afterprint", clear, { once: true });
    const t = setTimeout(() => window.print(), 100);
    return () => {
      clearTimeout(t);
      window.removeEventListener("afterprint", clear);
    };
  }, [slips]);

  async function removeSchool() {
    const all = (albums ?? []).filter((a) => a.school === current);
    if (window.prompt(`This deletes all ${all.length} student folders for ${current} from Melori. It can't be undone. The photos on your computer stay. Type DELETE to continue.`) !== "DELETE") return;
    setError("");
    for (const a of all) {
      try {
        await call(`/api/studio/school/albums/${a.id}`, "DELETE");
      } catch (err) {
        setError(message(err));
        break;
      }
    }
    await load();
  }

  return (
    <>
      <div className="min-h-screen bg-brand-background px-4 py-8 text-text-primary sm:px-6 print:hidden">
        <div className="mx-auto max-w-5xl">
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-3xl font-bold">School photos</h1>
            <Link href="/studio" className="text-text-secondary hover:text-brand-primary">← Studio</Link>
          </div>
          <p className="mt-1 text-text-secondary">Each child gets a private folder and a code. Families see only what you make available.</p>
          {error && <p role="alert" className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-300">{error}</p>}
          {note && <p role="status" className="mt-4 rounded-xl border border-brand-border bg-brand-surface p-4">{note}</p>}

          <section className="mt-6 rounded-xl border-2 border-brand-primary bg-brand-surface p-5">
            <h2 className="text-xl font-semibold">Shooting today?</h2>
            <p className="mt-1 text-text-secondary">Back up every photo to Melori while you shoot, filed under each child.</p>
            <Link href="/studio/school-photos/live" className="mt-3 inline-flex min-h-11 items-center rounded-full bg-brand-primary px-6 font-semibold text-white">Start live backup</Link>
          </section>

          <section className="mt-6 rounded-xl border border-brand-border bg-brand-surface p-5">
            <h2 className="text-xl font-semibold">Upload a picture day you already shot</h2>
            <p className="mt-1 text-text-secondary">Skip this if you used live backup. Sort your photos in the Picture Day tool first. Then pick the folder it saved, the one that starts with &quot;Sorted-&quot;.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-[2fr_1fr]">
              <label>School and picture day<input className={field} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="Poe Classical, Spring 2027" /></label>
              <label>Codes work for<select className={field} value={days} onChange={(e) => setDays(e.target.value)}><option value="30">30 days</option><option value="60">60 days</option><option value="90">90 days</option></select></label>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <label className={`${btn} inline-flex cursor-pointer items-center focus-within:outline focus-within:outline-2`}>
                Choose the sorted folder
                <input type="file" multiple className="sr-only" disabled={!!progress} {...{ webkitdirectory: "" }} onChange={(e) => { void pick(e.target.files); }} />
              </label>
              <button type="button" onClick={upload} disabled={!picked.length || !name.trim() || !!progress} className="min-h-11 rounded-full bg-brand-primary px-6 font-semibold text-white disabled:opacity-50">Upload</button>
              <span>{progress ? `Uploading ${progress.done} of ${progress.total}. Keep this page open.` : picked.length ? `${picked.length} students, ${picked.reduce((n, g) => n + g.files.length, 0)} photos` : ""}</span>
            </div>
          </section>

          {albums === null ? <p className="mt-8">Loading…</p> : !schools.length ? null : (
            <section className="mt-8">
              <div className="flex flex-wrap items-end gap-3">
                <label className="grow">School<select className={field} value={current} onChange={(e) => { setSchool(e.target.value); setOpenId(""); }}>{schools.map((s) => <option key={s}>{s}</option>)}</select></label>
                <label className="grow">Find a student<input className={field} value={search} onChange={(e) => setSearch(e.target.value)} /></label>
                <button type="button" className={btn} onClick={() => printSlips(list)}>Print {list.length} code slips</button>
              </div>
              <ul className="mt-4 space-y-3">
                {list.map((a) => (
                  <li key={a.id} className="rounded-xl border border-brand-border bg-brand-surface">
                    <button type="button" aria-expanded={openId === a.id} onClick={() => setOpenId(openId === a.id ? "" : a.id)} className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1 p-4 text-left">
                      <span><strong className="text-lg">{a.student}</strong><span className="block text-text-secondary">{[a.grade && `Grade ${a.grade.replace(/^grade\s*/i, "")}`, a.teacher].filter(Boolean).join(" · ")}</span></span>
                      <span className="text-right"><span className="font-mono text-lg">{show(a.code)}</span><span className="block text-text-secondary">{!a.is_active ? "Code is off" : new Date(a.expires_at) < new Date() ? "Code expired" : `${a.counts.hidden} hidden, ${a.counts.proof} proof, ${a.counts.download} download`}</span></span>
                    </button>
                    {openId === a.id && <AlbumPanel album={a} onChanged={load} onPrint={() => printSlips([a])} onDeleted={() => { setOpenId(""); void load(); }} />}
                  </li>
                ))}
              </ul>
              <button type="button" className={`${btn} mt-8 text-red-300`} onClick={removeSchool}>Delete this whole picture day</button>
            </section>
          )}
        </div>
      </div>

      {slips.length > 0 &&
        // Straight under <body>, so the site's menu and footer can be left off the paper.
        createPortal(
          <div className="school-slips hidden bg-white text-black print:grid print:grid-cols-2">
            <style>{"@media print{body{background:#fff!important}body>*:not(.school-slips){display:none!important}}"}</style>
            {slips.map(({ album, qr }) => (
              <div key={album.id} className="break-inside-avoid border border-dashed border-gray-500 p-4 text-center">
                <p className="text-sm">Karl Ray Photography</p>
                <p className="text-xl font-bold">{album.student}</p>
                <p className="text-sm">{album.teacher}</p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qr} alt="" className="mx-auto h-36 w-36" />
                <p>Scan, or go to <strong>melori.org/photos</strong></p>
                <p className="my-1 font-mono text-2xl font-bold">{show(album.code)}</p>
                <p className="text-sm">Keep this code private. It opens your child&apos;s photos until {new Date(album.expires_at).toLocaleDateString()}.</p>
                <p className="text-sm">Questions? {PHOTO_PHONE_DISPLAY}</p>
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}

function AlbumPanel({ album, onChanged, onPrint, onDeleted }: { album: Album; onChanged: () => Promise<void>; onPrint: () => void; onDeleted: () => void }) {
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const url = `/api/studio/school/albums/${album.id}`;

  useEffect(() => {
    call<{ photos: Photo[] }>(url).then((r) => setPhotos(r.photos)).catch((err) => setError(message(err)));
  }, [url]);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (err) {
      setError(message(err));
    }
    setBusy(false);
  }
  const mark = (ids: string[], status: Status) =>
    run(async () => {
      await call("/api/studio/school/photos", "PATCH", { albumId: album.id, photoIds: ids, status });
      setPhotos((p) => p?.map((x) => (ids.includes(x.id) ? { ...x, status } : x)) ?? null);
      await onChanged();
    });
  const replace = (photo: Photo, file: File | undefined) =>
    file &&
    run(async () => {
      if (file.type !== "image/jpeg") throw new Error("Pick a JPEG photo.");
      const slot = await call<{ photoId: string; uploadUrl: string }>(`${url}/photos`, "POST", { filename: photo.filename, replace: true });
      const put = await fetch(slot.uploadUrl, { method: "PUT", headers: { "Content-Type": "image/jpeg" }, body: file });
      if (!put.ok) throw new Error("The upload didn't finish. Try again.");
      await call(`/api/studio/school/photos/${slot.photoId}/finalize`, "POST");
      setPhotos((await call<{ photos: Photo[] }>(url)).photos);
    });
  const change = (body: object) => run(async () => { await call(url, "PATCH", body); await onChanged(); });

  return (
    <div className="border-t border-brand-border p-4">
      {error && <p role="alert" className="mb-3 text-red-300">{error}</p>}
      {!photos ? (!error && <p>Loading photos…</p>) : !photos.length ? <p>No photos in this folder.</p> : (
        <>
          <p className="text-text-secondary">Hidden: only you see it. Proof: the family sees it with a watermark. Download: the family can save the clean photo.</p>
          <div className="mt-3 flex flex-wrap items-center gap-2"><span>Make all:</span>{STATUSES.map((s) => <button key={s} type="button" disabled={busy} className={btn} onClick={() => mark(photos.map((p) => p.id), s)}>{LABEL[s]}</button>)}</div>
          <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {photos.map((p) => (
              <li key={p.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.thumbUrl && <img src={p.thumbUrl} alt={p.filename} loading="lazy" className="aspect-[4/5] w-full rounded-lg bg-black object-contain" />}
                <p className="mt-1 truncate text-sm">{p.filename}{p.download_count ? ` · saved ${p.download_count}×` : ""}</p>
                <select aria-label={`Who can see ${p.filename}`} value={p.status} disabled={busy} onChange={(e) => mark([p.id], e.target.value as Status)} className={`mt-1 w-full rounded-lg border bg-brand-background px-3 py-2 ${p.status === "hidden" ? "border-brand-border" : "border-brand-primary"}`}>
                  {STATUSES.map((s) => <option key={s} value={s}>{LABEL[s]}</option>)}
                </select>
                <label className="mt-1 flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-brand-border text-sm focus-within:outline focus-within:outline-2">
                  Replace with edited photo
                  <input type="file" accept="image/jpeg" className="sr-only" disabled={busy} onChange={(e) => { void replace(p, e.target.files?.[0]); e.target.value = ""; }} />
                </label>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="mt-5 flex flex-wrap gap-2 border-t border-brand-border pt-4">
        <button type="button" className={btn} onClick={onPrint}>Print code slip</button>
        <button type="button" disabled={busy} className={btn} onClick={() => change({ active: !album.is_active })}>{album.is_active ? "Turn code off" : "Turn code on"}</button>
        <button type="button" disabled={busy} className={btn} onClick={() => window.confirm("Make a new code? The old one stops working right away.") && change({ newCode: true })}>New code</button>
        <button type="button" disabled={busy} className={btn} onClick={() => change({ days: 30 })}>Set to 30 days from now</button>
        <button type="button" disabled={busy} className={`${btn} text-red-300`} onClick={() => window.confirm(`Delete ${album.student}'s photos from Melori? This can't be undone.`) && run(async () => { await call(url, "DELETE"); onDeleted(); })}>Delete</button>
      </div>
    </div>
  );
}
