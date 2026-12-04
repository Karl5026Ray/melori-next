import { Hand, Heart, LogOut, Send, Users } from "lucide-react";
import PhoneFrame, { FACES } from "./PhoneFrame";

// What an MM Faces live looks like from inside, on a phone (Karl, 3 Dec 2026:
// "I want one created for live streaming as well"). Mirrors the real room
// (faces/LiveRoom): a camera grid of everyone on screen, the LIVE badge and
// viewer count up top, comments floating over the video, and the hand /
// heart / leave controls. Faces are fictional AI images, never members — this
// renders on the public /faces page too (see FeatureTeaser's rules).

const ON_CAMERA = [
  { name: "Host", face: FACES[1], host: true },
  { name: "Tasha", face: FACES[2] },
  { name: "Leo", face: FACES[5] },
  { name: "Imani", face: FACES[8] },
];

function Tile({ name, face, host }: { name: string; face: string; host?: boolean }) {
  return (
    <div className="relative overflow-hidden rounded-lg bg-black">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={face} alt="" loading="lazy" className="h-full w-full object-cover" />
      <span className="absolute bottom-1 left-1 rounded bg-black/55 px-1.5 py-0.5 text-[9px] font-semibold text-white backdrop-blur">
        {name}
        {host && <span className="ml-1 text-[#a78bfa]">· host</span>}
      </span>
    </div>
  );
}

export default function FacesPhoneSample() {
  return (
    <PhoneFrame label="Sample screen: an MM Faces live on a phone">
      <div className="relative flex h-full flex-col bg-black pt-9 text-white" data-testid="faces-sample">
        {/* Camera grid fills the screen, like the real room. */}
        <div className="grid flex-1 grid-cols-2 grid-rows-2 gap-0.5 p-0.5">
          {ON_CAMERA.map((p) => (
            <Tile key={p.name} {...p} />
          ))}
        </div>

        {/* Top bar over the video */}
        <div className="absolute inset-x-0 top-9 flex items-center gap-2 px-3 pt-1">
          <span className="rounded bg-[#ef4444] px-1.5 py-0.5 text-[9px] font-bold tracking-wider">LIVE</span>
          <p className="min-w-0 flex-1 truncate text-[12px] font-bold [text-shadow:0_1px_3px_rgba(0,0,0,0.9)]">
            Studio Q&amp;A — new single
          </p>
          <span className="flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-semibold backdrop-blur">
            <Users className="h-3 w-3" aria-hidden /> 87
          </span>
        </div>

        {/* Floating comments over the lower half */}
        <div className="pointer-events-none absolute inset-x-0 bottom-[5.5rem] space-y-1 px-3 text-[11px] leading-snug [text-shadow:0_1px_3px_rgba(0,0,0,0.95)]">
          <p className="opacity-60"><span className="font-semibold text-[#14b8a6]">Kiana</span> joined</p>
          <p className="opacity-80"><span className="font-semibold text-[#a78bfa]">Dre</span> when does it drop?? 🔥</p>
          <p><span className="font-semibold text-[#ec4899]">Marcus</span> run the hook one more time</p>
          <p className="text-[#fcd34d]">Jordan raised a hand ✋</p>
        </div>

        {/* Hearts drifting up on the right */}
        <div className="pointer-events-none absolute bottom-20 right-3 flex flex-col items-center gap-1" aria-hidden>
          <Heart className="h-3 w-3 fill-[#ec4899] text-[#ec4899] opacity-40" />
          <Heart className="h-4 w-4 fill-[#ec4899] text-[#ec4899] opacity-70" />
          <Heart className="h-5 w-5 fill-[#ec4899] text-[#ec4899]" />
        </div>

        <div className="flex items-center gap-1.5 bg-black px-2.5 py-2.5">
          <span className="flex h-9 min-w-0 flex-1 items-center justify-between whitespace-nowrap rounded-full bg-white/10 pl-3 pr-1 text-[11px] text-white/60">
            Comment
            <span className="grid h-7 w-9 place-items-center rounded-full bg-[#8b5cf6]">
              <Send className="h-3 w-3 text-white" aria-hidden />
            </span>
          </span>
          <span className="grid h-9 w-9 place-items-center rounded-full bg-white/10">
            <Hand className="h-4 w-4 text-[#f59e0b]" aria-hidden />
          </span>
          <span className="grid h-9 w-9 place-items-center rounded-full bg-white/10">
            <Heart className="h-4 w-4 text-[#ec4899]" aria-hidden />
          </span>
          <span className="grid h-9 w-9 place-items-center rounded-full bg-[#ef4444]/20">
            <LogOut className="h-4 w-4 text-[#ef4444]" aria-hidden />
          </span>
        </div>
      </div>
    </PhoneFrame>
  );
}
