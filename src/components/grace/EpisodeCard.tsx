"use client";

import { useState } from "react";
import type { GraceEpisode } from "@/lib/grace";

// The YouTube player loads only after a tap: a page of 30+ live players would
// stall a phone, and nothing on Melori starts sound on its own.
export default function EpisodeCard({ episode: e, big = false }: { episode: GraceEpisode; big?: boolean }) {
  const [playing, setPlaying] = useState(false);
  const [src, setSrc] = useState(`https://i.ytimg.com/vi/${e.youtube_id}/oar2.jpg`);
  return (
    <article>
      <div className="relative aspect-[9/16] overflow-hidden rounded-2xl bg-black">
        {playing ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${e.youtube_id}?autoplay=1&playsinline=1&rel=0`}
            title={`Dish #${e.dish}: ${e.title}`}
            className="h-full w-full"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            aria-label={`Play Dish #${e.dish}: ${e.title}`}
            className="group h-full w-full"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt=""
              loading={big ? "eager" : "lazy"}
              onError={() => setSrc(`https://i.ytimg.com/vi/${e.youtube_id}/hqdefault.jpg`)}
              className="h-full w-full object-cover"
            />
            <span
              aria-hidden="true"
              className={`absolute bottom-3 left-3 flex items-center justify-center rounded-full bg-[#E0115F] text-white transition-transform group-hover:scale-105 ${big ? "h-16 w-16" : "h-11 w-11"}`}
            >
              <svg viewBox="0 0 24 24" fill="currentColor" className={big ? "h-8 w-8" : "h-5 w-5"}>
                <path d="M8 5v14l11-7z" />
              </svg>
            </span>
          </button>
        )}
      </div>
      <h3 className={`mt-2 font-bold leading-snug ${big ? "text-xl" : "text-base"}`}>{e.title}</h3>
      <p className="text-sm text-text-secondary">
        Dish #{e.dish}, ${e.price}
      </p>
    </article>
  );
}
