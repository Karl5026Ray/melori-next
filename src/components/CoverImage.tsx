"use client";

import { useEffect, useRef, useState } from "react";
import { canResize, imgProps } from "@/lib/img";
import ExplicitCoverBadge from "@/components/ExplicitCoverBadge";

interface CoverImageProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
  rounded?: string;
  // When set and no image is available, the placeholder shows the initials
  // derived from this name (e.g. an artist/profile name) instead of the
  // generic music-note glyph.
  name?: string;
  // Explicit track/release: overlays the Melori explicit seal on the cover.
  explicit?: boolean | null;
  // How wide the image is drawn, for picking a right-sized file.
  sizes?: string;
  // The page's main picture: load it first instead of lazily.
  priority?: boolean;
}

// First letter of the name, or the first letters of the first two words.
// Returns "" when there's nothing usable so callers fall back to the glyph.
function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
}

// Renders a cover/avatar image with a branded gradient placeholder when the
// source is missing or fails to load.
export default function CoverImage({
  src,
  alt,
  className = "",
  rounded = "rounded-lg",
  name,
  explicit = false,
  sizes = "(max-width: 640px) 45vw, 300px",
  priority = false,
}: CoverImageProps) {
  const [failed, setFailed] = useState(false);
  // The resized copy failed: try the original once before the placeholder.
  const [original, setOriginal] = useState(false);
  const onError = () => {
    if (!original && canResize(src)) setOriginal(true);
    else setFailed(true);
  };
  // A picture that failed before React was listening never fires onError.
  const imgRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth === 0) onError();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const showPlaceholder = !src || failed;

  if (showPlaceholder) {
    const initials = name ? getInitials(name) : "";
    return (
      <div
        className={`${explicit ? "relative " : ""}flex items-center justify-center bg-gradient-to-br from-brand-accent/30 to-brand-primary/40 ${rounded} ${className}`}
        aria-label={alt}
        role="img"
      >
        {initials ? (
          // SVG <text> so the initials scale with the container at any size.
          <svg
            viewBox="0 0 100 100"
            className="h-full w-full"
            aria-hidden
          >
            <text
              x="50"
              y="52"
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={initials.length > 1 ? 42 : 52}
              fontWeight="700"
              fill="#ffffff"
            >
              {initials}
            </text>
          </svg>
        ) : (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="h-1/3 w-1/3 text-white/70"
            aria-hidden
          >
            <path
              d="M9 18V5l12-2v13"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle
              cx="6"
              cy="18"
              r="3"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <circle
              cx="18"
              cy="16"
              r="3"
              stroke="currentColor"
              strokeWidth="1.5"
            />
          </svg>
        )}
        <ExplicitCoverBadge explicit={explicit} />
      </div>
    );
  }

  const picture = {
    ...(original ? { src } : imgProps(src, sizes)),
    alt,
    loading: priority ? ("eager" as const) : ("lazy" as const),
    fetchPriority: priority ? ("high" as const) : undefined,
    decoding: "async" as const,
    onError,
  };

  // Explicit covers need a positioned box for the seal. The caller's sizing
  // classes move to the wrapper and the image fills it; clean covers keep the
  // bare <img> exactly as before, so nothing else on the site shifts.
  if (explicit) {
    return (
      <div className={`relative overflow-hidden ${rounded} ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={imgRef}
      {...picture}
          className="h-full w-full object-cover"
        />
        <ExplicitCoverBadge explicit />
      </div>
    );
  }

  return (
    // A plain <img> on purpose: `src` can be any host and callers size it with
    // arbitrary classNames. Melori-hosted pictures are resized (src/lib/img.ts);
    // everything else loads as is.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={imgRef}
      {...picture}
      className={`object-cover ${rounded} ${className}`}
    />
  );
}
