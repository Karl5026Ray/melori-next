import { ChevronDown, Hand, Mic, MicOff, Send, Share2, Smile } from "lucide-react";
import PhoneFrame, { FACES, Face } from "./PhoneFrame";

// What a Space looks like from inside, on a phone (Karl, 2 Dec 2026: "I dont
// think people understand when they click it"). Mirrors the real room
// (SpacesRoomScreen): LIVE badge, stage of speakers, listeners, chat, the
// raise-hand bar. Everyone shown is a fictional AI-generated face, never a
// member: this page is public (see FeatureTeaser's rules).

const STAGE = [
  { name: "Host", face: FACES[0], speaking: true, muted: false },
  { name: "Dre", face: FACES[1], speaking: false, muted: false },
  { name: "Maya", face: FACES[2], speaking: false, muted: true },
  { name: "Kenji", face: FACES[3], speaking: false, muted: true },
  { name: "Priya", face: FACES[4], speaking: false, muted: false },
  { name: "Sam", face: FACES[5], speaking: false, muted: true },
];
const LISTENERS = FACES.slice(6, 12);

export default function SpacesPhoneSample() {
  return (
    <PhoneFrame label="Sample screen: a live Space on a phone">
      <div className="flex h-full flex-col bg-[#0a0a0f] pt-9 text-[#f8fafc]" data-testid="spaces-sample">
        <div className="flex items-center gap-2 px-3 pb-2">
          <ChevronDown className="h-5 w-5 text-[#94a3b8]" aria-hidden />
          <span className="rounded bg-[#ef4444] px-1.5 py-0.5 text-[9px] font-bold tracking-wider">LIVE</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-bold leading-tight">Late Night Writing Room</p>
            <p className="text-[10px] text-[#94a3b8]">42 listening</p>
          </div>
          <span className="grid h-7 w-7 place-items-center rounded-full border border-[#2a2a3e] bg-[#1e1e2e]">
            <Share2 className="h-3.5 w-3.5" aria-hidden />
          </span>
        </div>

        <div className="mx-3 rounded-2xl border border-[#2a2a3e] bg-[#151520] p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#94a3b8]">On stage</p>
          <div className="mt-2 grid grid-cols-3 gap-x-2 gap-y-3">
            {STAGE.map((p) => (
              <div key={p.name} className="flex flex-col items-center">
                <div className="relative">
                  <Face
                    src={p.face}
                    size={58}
                    ring={p.speaking ? "ring-[3px] ring-[#8b5cf6] ring-offset-2 ring-offset-[#151520]" : ""}
                  />
                  <span className="absolute -bottom-0.5 -right-0.5 grid h-5 w-5 place-items-center rounded-full border-2 border-[#151520] bg-[#1e1e2e]">
                    {p.muted ? (
                      <MicOff className="h-2.5 w-2.5 text-[#94a3b8]" aria-hidden />
                    ) : (
                      <Mic className="h-2.5 w-2.5 text-[#a78bfa]" aria-hidden />
                    )}
                  </span>
                </div>
                <span className="mt-1 text-[10px] font-medium">{p.name}</span>
                {p.speaking && <span className="text-[8px] font-semibold text-[#a78bfa]">speaking</span>}
              </div>
            ))}
          </div>
        </div>

        <div className="mx-3 mt-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#94a3b8]">Listening</p>
          <div className="mt-1.5 flex items-center">
            {LISTENERS.map((f, i) => (
              <span key={f} className={i ? "-ml-2" : ""}>
                <Face src={f} size={32} ring="ring-2 ring-[#0a0a0f]" />
              </span>
            ))}
            <span className="-ml-2 grid h-8 w-8 place-items-center rounded-full bg-[#1e1e2e] text-[9px] font-semibold ring-2 ring-[#0a0a0f]">
              +36
            </span>
          </div>
        </div>

        <div className="mx-3 mt-2.5 flex-1 space-y-1.5 overflow-hidden text-[11px] leading-snug">
          <p><span className="font-semibold text-[#a78bfa]">Dre</span> play the second verse again 🔥</p>
          <p><span className="font-semibold text-[#14b8a6]">Kiana</span> that hook is stuck in my head</p>
          <p><span className="font-semibold text-[#ec4899]">Marcus</span> 🙌🙌</p>
          <p className="text-[#94a3b8]">Priya raised a hand ✋</p>
        </div>

        <div className="flex items-center gap-1.5 border-t border-[#2a2a3e] bg-[#0a0a0f] px-2.5 py-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-[#1e1e2e]">
            <Hand className="h-4 w-4 text-[#f59e0b]" aria-hidden />
          </span>
          <span className="grid h-9 w-9 place-items-center rounded-full bg-[#1e1e2e]">
            <Smile className="h-4 w-4" aria-hidden />
          </span>
          <span className="flex h-9 flex-1 items-center justify-between rounded-full bg-[#1e1e2e] pl-3 pr-1 text-[11px] text-[#94a3b8]">
            Write a comment
            <span className="grid h-7 w-9 place-items-center rounded-full bg-[#8b5cf6]">
              <Send className="h-3 w-3 text-white" aria-hidden />
            </span>
          </span>
        </div>
      </div>
    </PhoneFrame>
  );
}
