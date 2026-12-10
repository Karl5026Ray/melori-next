"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  X,
  ArrowLeft,
  Download,
  Camera,
  ChevronLeft,
  ChevronRight,
  Share2,
  Trash2,
  Plus,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { SITE_URL } from "@/lib/site";
import { folderShareKeys, FOLDER_QUERY_PARAM } from "./share";
import {
  OwnerBar,
  deletePhoto,
  downloadOriginal,
  useGalleryOwner,
} from "./OwnerTools";

export interface ViewerImage {
  id: string;
  folderId: string | null;
  previewUrl: string;
  thumbnailUrl: string;
  blurHash: string | null;
  caption: string | null;
  filename: string | null;
}

export interface ViewerFolder {
  id: string;
  name: string;
  coverPhotoId: string | null;
}

// Last-resort copy for browsers without the async clipboard API (older iOS
// Safari, non-secure contexts). Returns whether the copy succeeded.
function legacyCopy(text: string): boolean {
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.className = "pointer-events-none fixed -left-full top-0 opacity-0";
  document.body.appendChild(field);
  try {
    field.select();
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    field.remove();
  }
}

export default function GalleryViewer({
  galleryId,
  ownerId,
  gallerySlug,
  galleryName,
  clientName,
  allowDownloads,
  cleanPreviews = false,
  stampedLeft = 0,
  folders,
  images,
  initialFolder,
}: {
  galleryId: string;
  ownerId: string;
  gallerySlug: string;
  galleryName: string;
  clientName: string | null;
  allowDownloads: boolean;
  /** Gallery shows unwatermarked previews (the public portfolio). */
  cleanPreviews?: boolean;
  /** Photos in a clean gallery that still carry an old watermarked preview. */
  stampedLeft?: number;
  folders: ViewerFolder[];
  images: ViewerImage[];
  initialFolder: string | null;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [shareState, setShareState] = useState<{
    key: string;
    copied: boolean;
  } | null>(null);
  const shareTimerRef = useRef<number | null>(null);

  const router = useRouter();
  const isOwner = useGalleryOwner(ownerId);
  // Owner upload panel: undefined = closed, null = no folder, else folder id.
  const [uploadTarget, setUploadTarget] = useState<string | null | undefined>(
    undefined,
  );
  const ownerBarRef = useRef<HTMLDivElement | null>(null);
  // Photos the owner just deleted, hidden at once while the page refreshes.
  const [removed, setRemoved] = useState<Set<string>>(() => new Set());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // The owner can always pull originals; visitors only when downloads are on.
  const canDownload = allowDownloads || isOwner;

  async function handleDownload(imageId: string) {
    setBusyId(imageId);
    const err = await downloadOriginal(gallerySlug, imageId);
    setBusyId(null);
    if (err) setNotice(err);
  }

  async function handleDelete(img: ViewerImage) {
    if (
      !window.confirm(
        `Delete ${img.filename ?? "this photo"}? The full-resolution original is removed too. This can't be undone.`,
      )
    )
      return;
    setBusyId(img.id);
    const err = await deletePhoto(img.id);
    setBusyId(null);
    if (err) {
      setNotice(err);
      return;
    }
    setActiveIndex(null);
    setRemoved((prev) => new Set(prev).add(img.id));
    router.refresh();
  }

  function addPhotosTo(folderKey: string) {
    if (openKey) backToMain();
    setUploadTarget(folderKey === "unfiled" ? null : folderKey);
    requestAnimationFrame(() =>
      ownerBarRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  }

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(t);
  }, [notice]);

  // Group images by folder, preserving order. Images without a folder land in
  // an implicit "Gallery" group rendered first.
  const groups = useMemo(() => {
    const byFolder = new Map<string | null, ViewerImage[]>();
    for (const img of images) {
      if (removed.has(img.id)) continue;
      const key = img.folderId;
      if (!byFolder.has(key)) byFolder.set(key, []);
      byFolder.get(key)!.push(img);
    }
    const result: {
      key: string;
      name: string;
      items: ViewerImage[];
      cover: ViewerImage;
    }[] = [];
    const unfiled = byFolder.get(null);
    if (unfiled?.length)
      result.push({
        key: "unfiled",
        name: "Gallery",
        items: unfiled,
        cover: unfiled[0],
      });
    for (const folder of folders) {
      const items = byFolder.get(folder.id);
      if (!items?.length) continue;
      const chosen = folder.coverPhotoId
        ? items.find((img) => img.id === folder.coverPhotoId)
        : undefined;
      result.push({
        key: folder.id,
        name: folder.name,
        items,
        cover: chosen ?? items[0],
      });
    }
    const shareKeys = folderShareKeys(result);
    return result.map((group) => ({
      ...group,
      shareKey: shareKeys.get(group.key)!,
    }));
  }, [images, folders, removed]);

  // A `?folder=` deep link opens the matching group on load; anything we can't
  // match just falls through to the normal collapsed view.
  const [openKey, setOpenKey] = useState<string | null>(
    () =>
      groups.find(
        (g) => g.shareKey === initialFolder || g.key === initialFolder,
      )?.key ?? null,
  );

  const openGroup = groups.find((g) => g.key === openKey) ?? null;

  const lightboxItems = openGroup?.items ?? [];
  const active = activeIndex !== null ? (lightboxItems[activeIndex] ?? null) : null;

  // Karl, 9 Dec 2026: a category used to open as a panel BELOW the grid, so on a
  // phone nothing visible changed and people didn't know it had opened. Now a
  // category takes over the whole screen with a back arrow to the main page.
  //
  // Opening pushes a history entry, so the phone's own Back button also returns
  // to the main page instead of leaving the gallery. pushedRef remembers that we
  // pushed, so the on-screen back arrow can use history.back() too.
  const pushedRef = useRef(false);

  useEffect(() => {
    const onPop = () => {
      const key = new URL(window.location.href).searchParams.get(FOLDER_QUERY_PARAM);
      const match = key ? groups.find((g) => g.shareKey === key || g.key === key) : null;
      pushedRef.current = false;
      setActiveIndex(null);
      setOpenKey(match?.key ?? null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [groups]);

  // While a category is open: start it at the top, stop the page behind it
  // scrolling, and let Escape close it (the lightbox handles its own keys).
  const categoryScrollRef = useRef<HTMLDivElement | null>(null);
  // Keyed on the group actually being on screen, not just openKey: deleting the
  // last photo in a category removes the group while openKey still points at it.
  const shownKey = openGroup?.key ?? null;
  useEffect(() => {
    if (!shownKey) return;
    categoryScrollRef.current?.scrollTo({ top: 0 });
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [shownKey]);

  // A category that emptied out (last photo deleted) closes itself.
  useEffect(() => {
    if (openKey && !openGroup) setOpenKey(null);
  }, [openKey, openGroup]);

  // Keep the address bar in sync with the open folder so the page can always be
  // shared or reloaded as-is. replaceState avoids a navigation (and the RSC
  // refetch a router.replace would trigger on this force-dynamic route).
  useEffect(() => {
    const url = new URL(window.location.href);
    if (openGroup) url.searchParams.set(FOLDER_QUERY_PARAM, openGroup.shareKey);
    else url.searchParams.delete(FOLDER_QUERY_PARAM);
    const next = `${url.pathname}${url.search}${url.hash}`;
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (next !== current) window.history.replaceState(null, "", next);
  }, [openGroup]);

  useEffect(
    () => () => {
      if (shareTimerRef.current) window.clearTimeout(shareTimerRef.current);
    },
    [],
  );

  function openCategory(key: string) {
    const group = groups.find((g) => g.key === key);
    if (!group) return;
    setActiveIndex(null);
    const url = new URL(window.location.href);
    url.searchParams.set(FOLDER_QUERY_PARAM, group.shareKey);
    window.history.pushState(null, "", `${url.pathname}${url.search}${url.hash}`);
    pushedRef.current = true;
    setOpenKey(key);
  }

  function backToMain() {
    setActiveIndex(null);
    if (pushedRef.current) {
      window.history.back(); // popstate closes the category
      return;
    }
    // Arrived on a ?folder= deep link: there is no gallery page behind it in
    // history, so close in place and let the URL sync drop the param.
    setOpenKey(null);
  }

  function flashShareResult(key: string, copied: boolean) {
    setShareState({ key, copied });
    if (shareTimerRef.current) window.clearTimeout(shareTimerRef.current);
    shareTimerRef.current = window.setTimeout(() => setShareState(null), 1800);
  }

  async function shareGroup(group: {
    key: string;
    name: string;
    shareKey: string;
  }) {
    const url = `${SITE_URL}/gallery/${gallerySlug}?${FOLDER_QUERY_PARAM}=${encodeURIComponent(
      group.shareKey,
    )}`;
    const title = `${group.name} · ${galleryName}`;

    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({ title, text: title, url });
        return;
      }
    } catch (err) {
      // AbortError = the visitor dismissed the share sheet; not a failure, and
      // no reason to fall back to the clipboard behind their back.
      if (err instanceof Error && err.name === "AbortError") return;
    }

    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        flashShareResult(group.key, true);
        return;
      }
    } catch {
      // Clipboard permission denied — try the legacy path below.
    }

    flashShareResult(group.key, legacyCopy(url));
  }

  function showNext(dir: 1 | -1) {
    setActiveIndex((i) => {
      if (i === null) return i;
      const next = i + dir;
      if (next < 0 || next >= lightboxItems.length) return i;
      return next;
    });
  }

  return (
    <main className="min-h-screen bg-brand-background text-text-primary">
      <header className="border-b border-brand-border px-4 py-8 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-muted text-brand-primary">
              <Camera className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">
                {galleryName}
              </h1>
              <p className="text-sm text-text-secondary">
                {clientName ? `${clientName} · ` : ""}
                {images.length} photo{images.length === 1 ? "" : "s"}
              </p>
            </div>
          </div>
          {isOwner && (
            <div ref={ownerBarRef} className="scroll-mt-4">
              <OwnerBar
                galleryId={galleryId}
                folders={folders}
                allowDownloads={allowDownloads}
                cleanPreviews={cleanPreviews}
                stampedLeft={stampedLeft}
                uploadTarget={uploadTarget}
                setUploadTarget={setUploadTarget}
              />
            </div>
          )}
        </div>
      </header>

      {notice && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-[90] -translate-x-1/2 rounded-full bg-brand-surface px-4 py-2 text-sm font-semibold text-text-primary shadow-lg"
        >
          {notice}
        </div>
      )}

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {images.length === 0 ? (
          <div className="rounded-xl border border-brand-border bg-brand-surface p-8 text-center text-text-secondary">
            This gallery has no photos yet.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {groups.map((group) => {
                const isOpen = group.key === openKey;
                return (
                  <div
                    key={group.key}
                    className={`group relative overflow-hidden rounded-xl border bg-brand-surface transition-colors ${
                      isOpen
                        ? "border-brand-primary"
                        : "border-brand-border hover:border-brand-primary"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openCategory(group.key)}
                      aria-label={`Open ${group.name}, ${group.items.length} photo${group.items.length === 1 ? "" : "s"}`}
                      className="block w-full text-left"
                    >
                      <div className="relative aspect-square overflow-hidden bg-brand-muted">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={group.cover.thumbnailUrl}
                          alt={group.name}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                        <span className="absolute bottom-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-brand-background/80 text-text-primary">
                          <ChevronRight className="h-4 w-4" />
                        </span>
                      </div>
                      <div className="p-3">
                        <p className="truncate text-sm font-semibold">
                          {group.name}
                        </p>
                        <p className="mt-0.5 text-xs text-text-secondary">
                          {group.items.length} photo
                          {group.items.length === 1 ? "" : "s"}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        shareGroup(group);
                      }}
                      aria-label={`Share ${group.name}`}
                      className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-brand-background/80 text-text-primary transition-colors hover:bg-brand-background focus-visible:ring-2 focus-visible:ring-brand-primary"
                    >
                      <Share2 className="h-4 w-4" />
                    </button>
                    {shareState?.key === group.key && (
                      <span
                        role="status"
                        className="pointer-events-none absolute right-2 top-11 rounded-full bg-brand-background/90 px-2 py-1 text-[10px] font-semibold text-text-primary"
                      >
                        {shareState.copied ? "Link copied" : "Copy failed"}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

          </>
        )}
      </div>

      {openGroup && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={openGroup.name}
          ref={categoryScrollRef}
          onKeyDown={(e) => {
            if (e.key === "Escape" && activeIndex === null) backToMain();
          }}
          className="fixed inset-0 z-[75] overflow-y-auto bg-brand-background"
        >
          {/* Karl, 9 Dec 2026: in the app the back arrow sat under the phone's clock and
              couldn't be tapped, worst with the phone turned on its side, where the
              notch moves to the left edge. The bar now clears the status bar and
              the notch on every side. */}
          <div className="sticky top-0 z-10 border-b border-brand-border bg-brand-background/95 pt-[env(safe-area-inset-top,0px)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)] backdrop-blur">
            <div className="mx-auto flex max-w-6xl items-center gap-2 px-2 py-2 sm:px-4">
              <button
                type="button"
                onClick={backToMain}
                autoFocus
                aria-label={`Back to ${galleryName}`}
                className="flex h-11 items-center gap-2 rounded-full pl-2 pr-4 text-sm font-semibold text-text-primary hover:bg-brand-surface focus-visible:ring-2 focus-visible:ring-brand-primary"
              >
                <ArrowLeft className="h-5 w-5" />
                <span className="hidden sm:inline">All photos</span>
              </button>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-lg font-semibold">{openGroup.name}</h2>
                <p className="text-xs text-text-secondary">
                  {openGroup.items.length} photo{openGroup.items.length === 1 ? "" : "s"}
                </p>
              </div>
              {shareState?.key === openGroup.key && (
                <span role="status" className="text-xs font-semibold text-text-secondary">
                  {shareState.copied ? "Link copied" : "Copy failed"}
                </span>
              )}
              {isOwner && (
                <button
                  type="button"
                  onClick={() => addPhotosTo(openGroup.key)}
                  className="flex h-11 items-center gap-1.5 rounded-full bg-brand-primary px-3 text-xs font-semibold text-white hover:bg-brand-primary-dark"
                >
                  <Plus className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Add photos here</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => shareGroup(openGroup)}
                aria-label={`Share ${openGroup.name}`}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-brand-border text-text-secondary hover:border-brand-primary hover:text-text-primary focus-visible:ring-2 focus-visible:ring-brand-primary"
              >
                <Share2 className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                      {openGroup.items.map((img, idx) => (
                        <figure
                          key={img.id}
                          className="group relative overflow-hidden rounded-xl border border-brand-border bg-brand-surface"
                        >
                          <button
                            type="button"
                            onClick={() => setActiveIndex(idx)}
                            className="relative block aspect-square w-full overflow-hidden"
                            aria-label={`Open ${img.filename ?? "photo"}`}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={img.thumbnailUrl}
                              alt={img.caption ?? img.filename ?? "Gallery photo"}
                              loading="lazy"
                              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                          </button>
                          {canDownload ? (
                            <button
                              type="button"
                              onClick={() => handleDownload(img.id)}
                              disabled={busyId === img.id}
                              aria-label={`Download full resolution ${img.filename ?? "photo"}`}
                              className="absolute bottom-2 right-2 flex items-center gap-1 rounded-full bg-brand-background/85 px-2 py-1 text-[10px] font-semibold text-text-primary transition-opacity hover:bg-brand-background disabled:opacity-50 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                            >
                              <Download className="h-3 w-3" /> Full res
                            </button>
                          ) : null}
                          {isOwner && (
                            <button
                              type="button"
                              onClick={() => handleDelete(img)}
                              disabled={busyId === img.id}
                              aria-label={`Delete ${img.filename ?? "photo"}`}
                              className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-brand-background/85 text-red-400 transition-colors hover:bg-red-500/20 disabled:opacity-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </figure>
                      ))}
                    </div>
          </div>
          {/* A long, easy-to-hit way back at the bottom too (above the home bar). */}
          <div className="sticky bottom-0 z-10 border-t border-brand-border bg-brand-background/95 pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)] pl-[calc(env(safe-area-inset-left,0px)+1rem)] pr-[calc(env(safe-area-inset-right,0px)+1rem)] pt-3 backdrop-blur">
            <button
              type="button"
              onClick={backToMain}
              className="mx-auto flex h-12 w-full max-w-md items-center justify-center gap-2 rounded-full bg-brand-primary text-base font-semibold text-white focus-visible:ring-2 focus-visible:ring-white"
            >
              <ArrowLeft className="h-5 w-5" /> Back to all photos
            </button>
          </div>
        </div>
      )}


      {active && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-brand-background/95 p-4 backdrop-blur"
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveIndex(null)}
        >
          <button
            type="button"
            aria-label="Close"
            onClick={() => setActiveIndex(null)}
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-brand-surface text-text-primary transition-colors hover:bg-brand-muted"
          >
            <X className="h-5 w-5" />
          </button>

          {activeIndex !== null && activeIndex > 0 && (
            <button
              type="button"
              aria-label="Previous"
              onClick={(e) => {
                e.stopPropagation();
                showNext(-1);
              }}
              className="absolute left-4 flex h-11 w-11 items-center justify-center rounded-full bg-brand-surface text-text-primary transition-colors hover:bg-brand-muted"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
          )}
          {activeIndex !== null && activeIndex < lightboxItems.length - 1 && (
            <button
              type="button"
              aria-label="Next"
              onClick={(e) => {
                e.stopPropagation();
                showNext(1);
              }}
              className="absolute right-4 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-brand-surface text-text-primary transition-colors hover:bg-brand-muted"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          )}

          <div
            className="flex max-h-[90vh] max-w-[92vw] flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={active.previewUrl}
              alt={active.caption ?? active.filename ?? "Gallery photo"}
              className="max-h-[80vh] w-auto rounded-lg object-contain"
            />
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              {active.caption && (
                <p className="text-sm text-text-secondary">{active.caption}</p>
              )}
              {canDownload && (
                <button
                  type="button"
                  onClick={() => handleDownload(active.id)}
                  disabled={busyId === active.id}
                  className="flex items-center gap-1.5 rounded-full bg-brand-primary px-4 py-2 text-sm font-semibold text-white hover:bg-brand-primary-dark disabled:opacity-50"
                >
                  <Download className="h-4 w-4" />
                  {busyId === active.id ? "Preparing…" : "Download full resolution"}
                </button>
              )}
              {isOwner && (
                <button
                  type="button"
                  onClick={() => handleDelete(active)}
                  disabled={busyId === active.id}
                  className="flex items-center gap-1.5 rounded-full border border-red-500/40 px-4 py-2 text-sm font-semibold text-red-400 hover:bg-red-500/10 disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" /> Delete
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
