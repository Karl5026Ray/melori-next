"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import jsQR from "jsqr";
import { authFetch } from "@/lib/authClient";
import { assign, byCameraOrder, exifTaken, uploadName, type Shot } from "./plan";

// Live backup for picture day. Canon's EOS Utility saves each shot into a folder
// on this computer (and on the camera's card); this page watches that folder,
// reads the student cards, and copies every JPEG to that child's private album.
// Uploads that fail wait and go again, so losing the internet loses nothing.

interface Student {
  id: string;
  first: string;
  last: string;
  grade: string;
  teacher: string;
  no?: boolean;
}
interface Item extends Shot {
  file: File;
  size: number;
  thumb: string;
  bad?: boolean;
  sent?: { photoId: string; student: string }; // where Melori has it now
  busy?: boolean;
  retryAt?: number;
}
interface DirHandle {
  name: string;
  values(): AsyncIterable<{ kind: string; name: string; getFile(): Promise<File> } & DirHandle>;
}

const FIXES = "melori-school-live-fixes";
const btn = "min-h-11 rounded-full border border-brand-border px-5 disabled:opacity-50";
const field = "w-full rounded-xl border border-brand-border bg-brand-background px-4 py-3";
const nameOf = (s: Student) => `${s.first} ${s.last}`.trim();

async function api<T>(url: string, method: string, body?: unknown): Promise<T> {
  const res = await authFetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Melori didn't answer.");
  return data as T;
}

/** Card id, "?" for a card that isn't on this list, or null for a normal photo. */
function readCard(bitmap: ImageBitmap, ids: Set<string>): string | null {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  for (const edge of [1500, 800]) {
    const k = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.round(bitmap.width * k);
    canvas.height = Math.round(bitmap.height * k);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const px = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const id = /^MPD([A-Z0-9]{8})$/.exec(jsQR(px.data, px.width, px.height, { inversionAttempts: "dontInvert" })?.data ?? "")?.[1];
    if (id) return ids.has(id) ? id : "?";
  }
  return null;
}

async function thumbnail(bitmap: ImageBitmap): Promise<string> {
  const k = Math.min(1, 700 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * k);
  canvas.height = Math.round(bitmap.height * k);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.75));
  return blob ? URL.createObjectURL(blob) : "";
}

export default function LiveBackup() {
  const [students, setStudents] = useState<Student[]>([]);
  const [school, setSchool] = useState("");
  const [folder, setFolder] = useState("");
  const [error, setError] = useState("");
  const [trouble, setTrouble] = useState("");
  const [, redraw] = useState(0);
  const [moving, setMoving] = useState<{ path: string; to: string } | null>(null);
  const items = useRef(new Map<string, Item>());
  const fixes = useRef<Record<string, string>>({});
  const stop = useRef<() => void>(() => {});
  useEffect(() => () => stop.current(), []);

  async function loadList(file: File | undefined) {
    if (!file) return;
    try {
      const job = JSON.parse(await file.text());
      const list = job.students as Student[];
      if (!Array.isArray(list) || !list.length || !list.every((s) => /^[A-Z0-9]{8}$/.test(s.id))) throw new Error();
      setStudents(list.map((s) => ({ ...s, first: String(s.first ?? ""), last: String(s.last ?? ""), grade: String(s.grade ?? ""), teacher: String(s.teacher ?? "") })));
      setSchool([job.school, job.date].filter(Boolean).join(", "));
      setError("");
    } catch {
      setError("That isn't a Picture Day backup file. In the Picture Day tool, tap \"Save backup file\" and pick that file here.");
    }
  }

  async function start() {
    const picker = (window as unknown as { showDirectoryPicker?: (o: object) => Promise<DirHandle> }).showDirectoryPicker;
    if (!picker) return setError("Live backup needs Chrome or Edge on a computer.");
    let dir: DirHandle;
    try {
      dir = await picker.call(window, { mode: "read" });
    } catch {
      return;
    }
    setError("");
    setFolder(dir.name || "your photo folder");
    const storeKey = `${FIXES}:${school.trim()}`;
    try {
      fixes.current = JSON.parse(localStorage.getItem(storeKey) ?? "{}");
    } catch {
      fixes.current = {};
    }
    const byId = new Map(students.map((s) => [s.id, s]));
    const ids = new Set(byId.keys());
    const albums = new Map<string, Promise<string>>();
    const sizes = new Map<string, number>();
    let running = true;
    let wake: { release(): Promise<void> } | undefined;
    const nav = navigator as Navigator & { wakeLock?: { request(t: "screen"): Promise<{ release(): Promise<void> }> } };
    const stayAwake = () => nav.wakeLock?.request("screen").then((w) => { wake = w; }).catch(() => {});
    void stayAwake();
    const onVisible = () => { if (document.visibilityState === "visible") void stayAwake(); };
    const beforeLeave = (e: BeforeUnloadEvent) => { if ([...items.current.values()].some((i) => !i.card && !i.sent)) e.preventDefault(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("beforeunload", beforeLeave);
    stop.current = () => {
      running = false;
      void wake?.release();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("beforeunload", beforeLeave);
      for (const i of items.current.values()) URL.revokeObjectURL(i.thumb);
    };

    const album = (id: string) => {
      let p = albums.get(id);
      if (!p) {
        const s = byId.get(id)!;
        p = api<{ album: { id: string } }>("/api/studio/school/albums", "POST", {
          school: school.trim(), folder: `live/${id}`, student: nameOf(s) || "No name yet", grade: s.grade, teacher: s.teacher, days: 60,
        }).then((r) => r.album.id);
        albums.set(id, p);
        p.catch(() => albums.delete(id));
      }
      return p;
    };

    // One photo at a time to where it belongs: upload it, or move it if a late
    // card or a fix by hand changed whose it is.
    const send = async (item: Item, student: string) => {
      item.busy = true;
      try {
        const to = await album(student);
        if (item.sent) {
          await api("/api/studio/school/photos", "PATCH", { albumId: await album(item.sent.student), photoIds: [item.sent.photoId], toAlbumId: to });
          item.sent = { ...item.sent, student };
        } else {
          const filename = uploadName(item);
          const slot = await api<{ photoId: string; uploadUrl?: string; done?: boolean }>(`/api/studio/school/albums/${to}/photos`, "POST", { filename, live: true });
          if (!slot.done && slot.uploadUrl) {
            const put = await fetch(slot.uploadUrl, { method: "PUT", headers: { "Content-Type": "image/jpeg" }, body: item.file });
            if (!put.ok) throw new Error("The upload didn't finish.");
            await api(`/api/studio/school/photos/${slot.photoId}/finalize`, "POST");
          }
          item.sent = { photoId: slot.photoId, student };
        }
        item.retryAt = undefined;
        setTrouble("");
      } catch (err) {
        item.retryAt = Date.now() + 15_000;
        setTrouble(navigator.onLine ? (err instanceof Error ? err.message : "Upload trouble.") : "No internet.");
      }
      item.busy = false;
    };

    const uploader = async () => {
      while (running) {
        const plan = assign([...items.current.values()], fixes.current);
        const next = [...items.current.values()].sort(byCameraOrder).find((i) => {
          const who = plan.get(i.path);
          return who && !i.card && !i.bad && !i.busy && i.sent?.student !== who && (i.retryAt ?? 0) < Date.now();
        });
        if (next) {
          await send(next, plan.get(next.path)!);
          redraw((n) => n + 1);
        } else await new Promise((r) => setTimeout(r, 700));
      }
    };

    // EOS Utility may make a dated folder inside the one you pick.
    async function* walk(d: DirHandle, prefix = "", depth = 0): AsyncGenerator<{ path: string; get: () => Promise<File> }> {
      for await (const h of d.values()) {
        if (h.name.startsWith(".")) continue;
        if (h.kind === "directory") {
          if (depth < 2 && !h.name.startsWith("Sorted-")) yield* walk(h, `${prefix}${h.name}/`, depth + 1);
        } else if (/\.jpe?g$/i.test(h.name)) yield { path: prefix + h.name, get: () => h.getFile() };
      }
    }
    const watch = async () => {
      while (running) {
        try {
          for await (const found of walk(dir)) {
            if (!running) return;
            if (items.current.has(found.path)) continue;
            const file = await found.get();
            // Wait until the camera has finished writing: same size twice.
            if (!file.size || sizes.get(found.path) !== file.size) {
              sizes.set(found.path, file.size);
              continue;
            }
            const item: Item = { path: found.path, file, size: file.size, modified: file.lastModified, taken: exifTaken(await file.slice(0, 131_072).arrayBuffer()), card: null, thumb: "" };
            try {
              const bitmap = await createImageBitmap(file);
              item.card = readCard(bitmap, ids);
              item.thumb = await thumbnail(bitmap);
              bitmap.close();
            } catch {
              item.bad = true;
            }
            items.current.set(item.path, item);
            redraw((n) => n + 1);
          }
        } catch {
          setTrouble("I can't read the photo folder. Check that it's still there.");
        }
        await new Promise((r) => setTimeout(r, 1500));
      }
    };
    void watch();
    void uploader();
    void uploader();
  }

  function fix(path: string, to: string) {
    fixes.current = { ...fixes.current, [path]: to };
    try {
      localStorage.setItem(`${FIXES}:${school.trim()}`, JSON.stringify(fixes.current));
    } catch {
      // Private window: the fix still holds until the page closes.
    }
    setMoving(null);
    redraw((n) => n + 1);
  }

  const all = [...items.current.values()].sort(byCameraOrder);
  const plan = assign(all, fixes.current);
  const photos = all.filter((i) => !i.card);
  const last = all[all.length - 1];
  const nowId = last ? (last.card && last.card !== "?" ? last.card : (plan.get(last.path) ?? null)) : null;
  const now = students.find((s) => s.id === nowId);
  const mine = photos.filter((i) => nowId && plan.get(i.path) === nowId);
  const saved = photos.filter((i) => i.sent && i.sent.student === plan.get(i.path)).length;
  const loose = photos.filter((i) => !i.bad && !plan.get(i.path)).length;
  const bad = photos.filter((i) => i.bad).length;
  const seen = new Set(photos.map((i) => plan.get(i.path)));
  const wanted = students.filter((s) => !s.no && s.first !== "Spare");

  return (
    <div className="min-h-screen bg-brand-background px-4 py-8 text-text-primary sm:px-6">
      <div className="mx-auto max-w-5xl">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-3xl font-bold">Live backup</h1>
          <Link href="/studio/school-photos" className="text-text-secondary hover:text-brand-primary">← School photos</Link>
        </div>
        {error && <p role="alert" className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-300">{error}</p>}

        {!folder ? (
          <ol className="mt-6 space-y-4">
            <li className="rounded-xl border border-brand-border bg-brand-surface p-5">
              <h2 className="text-xl font-semibold">1. Set up the camera</h2>
              <ul className="mt-2 list-disc space-y-1 pl-6">
                <li>Set the camera to JPEG, or RAW + JPEG.</li>
                <li>Connect it to this computer and open Canon EOS Utility. Choose Remote Shooting.</li>
                <li>Set it to save to both the computer and the camera&apos;s memory card.</li>
                <li>Pick a new, empty folder for this picture day.</li>
              </ul>
              <p className="mt-2 text-text-secondary">You can open the same folder in Digital Photo Professional to look at and edit your photos.</p>
            </li>
            <li className="rounded-xl border border-brand-border bg-brand-surface p-5">
              <h2 className="text-xl font-semibold">2. Load the class list</h2>
              <p className="mt-1 text-text-secondary">Use the backup file from the Picture Day tool, so your printed cards match.</p>
              <label className={`${btn} mt-3 inline-flex cursor-pointer items-center focus-within:outline focus-within:outline-2`}>
                {students.length ? `${students.length} students loaded` : "Choose backup file"}
                <input type="file" accept=".json" className="sr-only" onChange={(e) => { void loadList(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
              {!!students.length && <label className="mt-3 block">School and picture day<input className={field} value={school} maxLength={120} onChange={(e) => setSchool(e.target.value)} /></label>}
            </li>
            <li className="rounded-xl border border-brand-border bg-brand-surface p-5">
              <h2 className="text-xl font-semibold">3. Choose the camera folder</h2>
              <p className="mt-1 text-text-secondary">Pick the same folder EOS Utility saves to. Then take one test shot.</p>
              <button type="button" onClick={start} disabled={!students.length || !school.trim()} className="mt-3 min-h-12 rounded-full bg-brand-primary px-6 text-lg font-semibold text-white disabled:opacity-50">Start live backup</button>
            </li>
          </ol>
        ) : (
          <>
            <div className="mt-6 grid gap-5 md:grid-cols-[1fr_1.2fr]">
              <div className="flex min-h-72 items-center justify-center overflow-hidden rounded-xl bg-black">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {last?.thumb ? <img src={last.thumb} alt="Latest photo" className="max-h-[420px] w-full object-contain" /> : <p className="p-6 text-text-secondary">Waiting for your first photo in &quot;{folder}&quot;…</p>}
              </div>
              <div className="rounded-xl border border-brand-border bg-brand-surface p-5" aria-live="polite">
                <p className="text-text-secondary">Now shooting</p>
                <p className={`text-4xl font-bold leading-tight ${last && !now ? "text-red-300" : ""}`}>{now ? nameOf(now) || "No name yet" : last?.card === "?" ? "This card isn't on your list" : last ? "No child yet" : "Nobody yet"}</p>
                <p className="mt-1 text-lg">{now ? [now.grade && `Grade ${now.grade.replace(/^grade\s*/i, "")}`, now.teacher].filter(Boolean).join(" · ") : last ? "Photograph the student's card." : ""}</p>
                {now && <p className="mt-1 text-lg">{mine.length} {mine.length === 1 ? "photo" : "photos"} so far</p>}
                <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-brand-border pt-4">
                  <div><dt className="text-text-secondary">On this computer</dt><dd className="text-3xl font-bold">{photos.length}</dd></div>
                  <div><dt className="text-text-secondary">On Melori</dt><dd className="text-3xl font-bold">{saved}</dd></div>
                </dl>
                <p className="mt-2">{photos.length === 0 ? "" : saved === photos.length ? "Every photo is on Melori." : `${photos.length - saved} still to back up. Keep this page open.`}</p>
                <p className="mt-1 text-text-secondary">This page can&apos;t see the memory card. Check that your camera shows the photos too.</p>
                {trouble && <p role="alert" className="mt-2 text-red-300">{trouble} Your photos are safe on this computer, and I&apos;ll keep trying.</p>}
              </div>
            </div>
            {(loose > 0 || bad > 0) && <p role="alert" className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-300">{loose > 0 && `${loose} photos have no child, so they aren't on Melori. Tap one below to choose the child. `}{bad > 0 && `${bad} photos couldn't be opened.`}</p>}
            <p className="mt-5 text-lg">{wanted.filter((s) => seen.has(s.id)).length} of {wanted.length} students photographed</p>
            <details className="mt-1"><summary className="cursor-pointer py-2">Who&apos;s left?</summary><p className="text-text-secondary">{wanted.filter((s) => !seen.has(s.id)).map(nameOf).join(", ") || "Everyone is done."}</p></details>

            <h2 className="mt-6 text-xl font-semibold">Latest photos</h2>
            <p className="text-text-secondary">Wrong name? Tap the first photo that&apos;s wrong and choose the right child.</p>
            {moving && (
              <div className="mt-3 flex flex-wrap items-end gap-3 rounded-xl border-2 border-brand-primary bg-brand-surface p-4">
                <label className="grow">{moving.path}, and every photo after it until the next card, belongs to<select className={field} value={moving.to} onChange={(e) => setMoving({ ...moving, to: e.target.value })}><option value="">Choose a child</option>{students.filter((s) => !s.no).map((s) => <option key={s.id} value={s.id}>{nameOf(s) || s.id}{s.grade && ` (Grade ${s.grade})`}</option>)}</select></label>
                <button type="button" className={btn} disabled={!moving.to} onClick={() => fix(moving.path, moving.to)}>Save</button>
                <button type="button" className={btn} onClick={() => setMoving(null)}>Cancel</button>
              </div>
            )}
            <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
              {all.slice(-30).reverse().map((i) => {
                const who = students.find((s) => s.id === (i.card ?? plan.get(i.path)));
                return (
                  <li key={i.path}>
                    <button type="button" onClick={() => setMoving({ path: i.path, to: who?.id ?? "" })} className={`w-full overflow-hidden rounded-lg border text-left ${who ? "border-brand-border" : "border-red-400"}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {i.thumb && <img src={i.thumb} alt="" className="aspect-square w-full bg-black object-contain" />}
                      <span className="block truncate px-2 pt-1 font-semibold">{who ? nameOf(who) : "No child"}</span>
                      <span className="block truncate px-2 pb-2 text-sm text-text-secondary">{i.card ? "Card" : i.sent && i.sent.student === plan.get(i.path) ? "On Melori" : "Waiting"} · {i.path.split("/").pop()}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
