import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";

// The sample phone screen from the public teaser pages, shown on the signed-in
// room lists too (Karl, 3 Dec 2026: "The screen samples in mm cinema and mm
// spaces, I need those on the signed in pages as well"). Members were landing
// on an empty list with no idea what a room looks like once they're in it.
//
// A native <details> so it works without JavaScript and members can fold it
// away. Pages pass `defaultOpen` = "no rooms right now": when the list is
// empty the sample is the most useful thing on screen; when rooms are live it
// starts folded so the real rooms stay at the top.
//
// The samples use fictional AI faces only — never pass member data in here.

export default function RoomSamplePeek({
  title,
  body,
  sample,
  defaultOpen,
  tone = "default",
}: {
  title: string;
  body: string;
  sample: ReactNode;
  defaultOpen: boolean;
  /** Cinema has its own black-and-gold surface. */
  tone?: "default" | "cinema";
}) {
  const box =
    tone === "cinema"
      ? "border-cinema-border bg-black/40 text-white"
      : "border-melori-border bg-melori-surface/60";
  const accent = tone === "cinema" ? "text-cinema-gold" : "text-melori-purple";

  return (
    <details
      open={defaultOpen}
      className={`group mb-6 rounded-2xl border ${box}`}
      data-testid="room-sample-peek"
    >
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        <span className={accent}>See what a room looks like</span>
        <ChevronDown
          className={`ml-auto h-4 w-4 transition-transform group-open:rotate-180 ${accent}`}
          aria-hidden
        />
      </summary>
      <div className="flex flex-col items-center gap-6 px-4 pb-6 md:flex-row md:items-center md:justify-center md:gap-12 md:px-8 md:[&>figure]:mx-0">
        <div className="max-w-sm text-center md:text-left">
          <p className="text-lg font-bold">{title}</p>
          <p className="mt-2 text-sm leading-relaxed opacity-70">{body}</p>
        </div>
        {sample}
      </div>
    </details>
  );
}
