"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";

/**
 * A silent looping preview that only downloads when it is about to be seen.
 * As a plain autoplaying <video> the WOE clip cost every front-page visitor
 * 2.4 MB up front, competing with the hero photo. The poster shows meanwhile.
 */
export default function LazyVideo({ src, ...rest }: ComponentProps<"video"> & { src: string }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    if (!("IntersectionObserver" in window)) {
      setNear(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setNear(true);
      },
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [near]);

  return (
    <video
      ref={ref}
      {...rest}
      src={near ? src : undefined}
      autoPlay
      muted
      loop
      playsInline
      preload={near ? "metadata" : "none"}
    />
  );
}
