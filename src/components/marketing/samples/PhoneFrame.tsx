import type { ReactNode } from "react";

// A phone outline for the sample screens on the public teaser pages. Pure
// markup, no images, so it stays sharp at any size.
export default function PhoneFrame({ children, label }: { children: ReactNode; label: string }) {
  return (
    <figure className="mx-auto w-[280px] shrink-0 sm:w-[300px]">
      <div className="relative rounded-[2.6rem] border border-white/15 bg-[#050507] p-2.5 shadow-[0_30px_80px_-20px_rgba(139,92,246,0.45)]">
        <div className="absolute left-1/2 top-3.5 z-20 h-5 w-24 -translate-x-1/2 rounded-full bg-black" aria-hidden />
        <div className="relative h-[560px] overflow-hidden rounded-[2.1rem] sm:h-[600px]">{children}</div>
      </div>
      <figcaption className="mt-3 text-center text-xs text-text-secondary">{label}</figcaption>
    </figure>
  );
}

export const FACES = Array.from({ length: 12 }, (_, i) => `/samples/faces/face-${String(i + 1).padStart(2, "0")}.jpg`);

export function Face({ src, size, ring }: { src: string; size: number; ring?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      className={`rounded-full object-cover ${ring ?? ""}`}
      style={{ width: size, height: size }}
    />
  );
}
