"use client";

import { useEffect, useState } from "react";
import { imgProps } from "@/lib/img";
import type { DoorAlbum } from "@/lib/homeDoor";

// The Music door (Karl's brief, 26 Dec 2026): real covers fanned like a
// selection screen. Each one comes to the front in turn with its title and
// artist, so every name can be read even on a phone. Holds still for anyone who
// asked their device for less motion. The card around it is the link.

const STEP_MS = 2600;

export default function AlbumPicker({ albums }: { albums: DoorAlbum[] }) {
  const n = albums.length;
  const [front, setFront] = useState(Math.floor(n / 2));

  useEffect(() => {
    if (n < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => {
      if (!document.hidden) setFront((f) => (f + 1) % n);
    }, STEP_MS);
    return () => clearInterval(t);
  }, [n]);

  const picked = albums[front] ?? albums[0]!;
  return (
    <div className="absolute inset-0 isolate" aria-hidden data-testid="door-albums">
      {albums.map((a, i) => {
        // Shortest way round, so the row wraps instead of running out.
        let d = (i - front + n) % n;
        if (d > n / 2) d -= n;
        const away = Math.abs(d);
        return (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={a.slug}
            {...imgProps(a.cover, "160px")}
            alt=""
            className="absolute left-1/2 top-[7%] aspect-square w-[42%] rounded-md object-cover shadow-lg shadow-black/70 ring-1 ring-white/15 transition-all duration-700 motion-reduce:transition-none"
            style={{
              zIndex: 10 - away,
              filter: d === 0 ? undefined : `brightness(${0.85 - away * 0.12})`,
              transform: `translateX(calc(-50% + ${d * 38}%)) translateY(${away * 4}%) rotate(${d * 4}deg) scale(${1 - away * 0.13})`,
            }}
          />
        );
      })}
      <p className="absolute inset-x-3 bottom-[5%] z-20 truncate text-center text-sm font-bold">
        {picked.title} <span className="font-medium text-[#c9a96e]">· {picked.artist}</span>
      </p>
    </div>
  );
}
