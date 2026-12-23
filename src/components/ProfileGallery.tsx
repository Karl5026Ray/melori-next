"use client";

import { useEffect, useState } from "react";
import { imgProps } from "@/lib/img";
import ReportButton from "@/components/social/ReportButton";

// Public "Photos" section rendered on artist pages and social profiles.
// Fetches the profile's gallery from the public read route and renders a
// responsive grid with a simple tap-to-enlarge lightbox. Renders nothing when
// the profile has no photos, so callers can drop it in unconditionally.

export type GalleryPhoto = {
  id: string;
  image_url: string;
  media_type?: "photo" | "video";
  sort_order: number;
};

const PREVIEW_COUNT = 8;

export default function ProfileGallery({
  profileId,
  heading = "Photos",
  className = "",
  initialPhotos,
  name,
}: {
  profileId: string | null | undefined;
  heading?: string;
  className?: string;
  /** Rendered with the page, so the grid doesn't push everything down when it
   *  arrives. The browser still re-reads it (a blocked pair gets an empty list). */
  initialPhotos?: GalleryPhoto[];
  /** Whose photos: used for the picture descriptions. */
  name?: string;
}) {
  const [photos, setPhotos] = useState<GalleryPhoto[]>(initialPhotos ?? []);
  const [showAll, setShowAll] = useState(false);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!profileId) {
      setPhotos([]);
      return;
    }
    (async () => {
      try {
        const res = await fetch(`/api/profiles/${profileId}/gallery`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const { photos: rows } = (await res.json()) as { photos: GalleryPhoto[] };
        if (!cancelled) setPhotos(Array.isArray(rows) ? rows : []);
      } catch {
        /* ignore — section simply stays hidden */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  if (!profileId || photos.length === 0) return null;

  // Two rows on a phone and a laptop, so a big gallery never buries the music.
  const shown = showAll ? photos : photos.slice(0, PREVIEW_COUNT);
  const describe = (i: number) => `${name ? `${name}, photo` : "Photo"} ${i + 1}`;

  return (
    <section className={className}>
      <h2 className="mb-4 text-2xl font-bold">{heading}</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {shown.map((p, i) => (
          <div
            key={p.id}
            className="group relative aspect-[3/4] overflow-hidden rounded-xl border border-white/10 bg-white/5"
          >
            {/* Report control — visible on hover, top-right. */}
            <div className="absolute right-2 top-2 z-10 rounded-full bg-black/50 p-1.5 opacity-0 backdrop-blur transition group-hover:opacity-100">
              <ReportButton
                contentType="gallery"
                contentId={p.id}
                reportedUser={profileId}
              />
            </div>
            <button
              type="button"
              onClick={() => setActive(p.image_url)}
              aria-label={`Open ${describe(i)}${p.media_type === "video" ? " (video)" : ""}`}
              className="h-full w-full"
            >
            {p.media_type === "video" ? (
              <>
                <video
                  src={p.image_url}
                  muted
                  playsInline
                  preload="metadata"
                  className="h-full w-full object-cover transition group-hover:scale-105"
                />
                <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur">
                    ▶
                  </span>
                </span>
              </>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                {...imgProps(p.image_url, "(max-width: 640px) 45vw, 280px")}
                alt={describe(i)}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover transition group-hover:scale-105"
              />
            )}
            </button>
          </div>
        ))}
      </div>
      {photos.length > shown.length && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="mt-4 w-full rounded-xl border border-brand-border px-4 py-3 text-sm font-semibold text-text-primary hover:border-brand-primary"
        >
          See all {photos.length} photos
        </button>
      )}

      {active && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setActive(null)}
          role="dialog"
          aria-modal="true"
        >
          {/\.(mp4|webm|mov|m4v)(\?|$)/i.test(active) ? (
            <video
              src={active}
              controls
              autoPlay
              playsInline
              className="h-auto max-h-[90vh] w-auto max-w-[92vw] rounded-2xl object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              {...imgProps(active, "92vw")}
              alt="Photo, full size"
              onClick={(e) => e.stopPropagation()}
              className="h-auto max-h-[90vh] w-auto max-w-[92vw] rounded-2xl object-contain"
            />
          )}
          <button
            type="button"
            onClick={() => setActive(null)}
            aria-label="Close"
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-2xl text-white hover:bg-white/20"
          >
            ×
          </button>
        </div>
      )}
    </section>
  );
}
