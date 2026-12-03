import { ChevronDown, Heart, Mic, Send, Users } from "lucide-react";
import { HOME_PLACEHOLDERS } from "@/lib/homeDoor";
import PhoneFrame, { FACES, Face } from "./PhoneFrame";

// What a Cinema room looks like from inside, on a phone (Karl, 2 Dec 2026).
// Mirrors the real room (CinemaRoomScreen): the shared screen with something
// playing, the host and voice seats, the chat stream, the audience rail and
// the reaction dock, in Cinema's gold-on-black. Faces are fictional AI images,
// never members. The screen shows a still from Karl's own WOE film.

const SEATS = [
  { name: "Host", face: FACES[7], talking: true },
  { name: "Marco", face: FACES[8], talking: false },
  { name: "Ray", face: FACES[9], talking: false },
  { name: "Ana", face: FACES[10], talking: false },
];
const AUDIENCE = [FACES[11], FACES[0], FACES[2], FACES[4], FACES[6], FACES[3], FACES[5]];

export default function CinemaPhoneSample() {
  return (
    <PhoneFrame label="Sample screen: a Cinema premiere on a phone">
      <div className="flex h-full flex-col bg-[#0b0b0b] pt-9 text-[#f5f0e6]" data-testid="cinema-sample">
        <div className="flex items-center gap-2 px-3 pb-2">
          <ChevronDown className="h-5 w-5 text-[#8a7440]" aria-hidden />
          <span className="rounded bg-[#e8c66a] px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-[#0b0b0b]">PREMIERE</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-bold leading-tight">WOE · Episode 101</p>
            <p className="flex items-center gap-1 text-[10px] text-[#a89a7a]">
              <Users className="h-3 w-3" aria-hidden /> 128 watching together
            </p>
          </div>
        </div>

        <div className="relative mx-2 overflow-hidden rounded-xl border border-[#2a2a2a] bg-black">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={HOME_PLACEHOLDERS.woeFilm} alt="" className="aspect-video w-full object-cover" loading="lazy" />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-2.5 pb-2 pt-6">
            <div className="h-1 overflow-hidden rounded-full bg-white/20">
              <div className="h-full w-[38%] rounded-full bg-[#e8c66a]" />
            </div>
            <div className="mt-1 flex justify-between text-[9px] text-white/80">
              <span>12:41</span>
              <span>everyone is at the same moment</span>
              <span>33:10</span>
            </div>
          </div>
          <span className="absolute right-2 top-2 flex items-center gap-1 text-lg" aria-hidden>
            <span className="animate-bounce" style={{ animationDuration: "1.8s" }}>❤️</span>
            <span className="animate-bounce" style={{ animationDuration: "2.2s" }}>😮</span>
          </span>
        </div>

        <div className="mx-3 mt-3 flex justify-between">
          {SEATS.map((s) => (
            <div key={s.name} className="flex flex-col items-center">
              <div className="relative">
                <Face
                  src={s.face}
                  size={52}
                  ring={s.talking ? "ring-[3px] ring-[#e8c66a] ring-offset-2 ring-offset-[#0b0b0b]" : "ring-1 ring-[#2a2a2a]"}
                />
                {s.talking && (
                  <span className="absolute -bottom-0.5 -right-0.5 grid h-5 w-5 place-items-center rounded-full border-2 border-[#0b0b0b] bg-[#e8c66a]">
                    <Mic className="h-2.5 w-2.5 text-[#0b0b0b]" aria-hidden />
                  </span>
                )}
              </div>
              <span className="mt-1 text-[10px]">{s.name}</span>
            </div>
          ))}
        </div>

        <div className="mx-3 mt-3 flex-1 space-y-1.5 overflow-hidden text-[11px] leading-snug">
          <p><span className="font-semibold text-[#e8c66a]">Marco</span> Patrice did NOT just say that 😭</p>
          <p><span className="font-semibold text-[#e8c66a]">Jordan</span> this soundtrack is crazy</p>
          <p><span className="font-semibold text-[#e8c66a]">Ana</span> Carter is in trouble</p>
          <p><span className="font-semibold text-[#e8c66a]">Host</span> wait for the ending 👀</p>
        </div>

        <div className="mx-3 flex items-center">
          {AUDIENCE.map((f, i) => (
            <span key={f + i} className={i ? "-ml-2" : ""}>
              <Face src={f} size={26} ring="ring-2 ring-[#0b0b0b]" />
            </span>
          ))}
          <span className="ml-2 text-[10px] text-[#a89a7a]">+121 in the audience</span>
        </div>

        <div className="mt-2 flex items-center gap-1.5 border-t border-[#2a2a2a] px-2.5 py-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-[#141414]">
            <Heart className="h-4 w-4 text-[#e8c66a]" aria-hidden />
          </span>
          <span className="flex h-9 flex-1 items-center justify-between rounded-full bg-[#141414] pl-3 pr-1 text-[11px] text-[#a89a7a]">
            Say something to the room
            <span className="grid h-7 w-9 place-items-center rounded-full bg-[#e8c66a]">
              <Send className="h-3 w-3 text-[#0b0b0b]" aria-hidden />
            </span>
          </span>
        </div>
      </div>
    </PhoneFrame>
  );
}
