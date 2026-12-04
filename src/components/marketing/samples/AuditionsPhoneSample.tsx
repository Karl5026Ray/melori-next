import { ChevronDown, Circle, FileText, ImageIcon, Lock, Users } from "lucide-react";
import PhoneFrame, { FACES } from "./PhoneFrame";

// What an MM Auditions room looks like from inside, on a phone (Karl, 3 Dec
// 2026: "And the audition as well"). Mirrors the real room
// (auditions/AuditionRoomScreen): director and actor on camera, the shared
// script with the current line marked, the materials the actor sent, and the
// lobby count. Faces and the script are fictional, never members.

export default function AuditionsPhoneSample() {
  return (
    <PhoneFrame label="Sample screen: an MM Auditions callback on a phone">
      <div className="flex h-full flex-col bg-[#0a0a0f] pt-9 text-[#f8fafc]" data-testid="auditions-sample">
        <div className="flex items-center gap-2 px-3 pb-2">
          <ChevronDown className="h-5 w-5 text-[#94a3b8]" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1 text-[10px] font-semibold text-[#14b8a6]">
              Callback <Lock className="h-2.5 w-2.5" aria-hidden /> Private
            </p>
            <p className="truncate text-[13px] font-bold leading-tight">&ldquo;Riverside&rdquo; — Lead role</p>
          </div>
          <span className="flex items-center gap-1 rounded-full bg-[#ef4444]/15 px-2 py-0.5 text-[9px] font-bold text-[#ef4444]">
            <Circle className="h-2 w-2 fill-current" aria-hidden /> REC 01:12
          </span>
        </div>

        {/* Director + actor on camera */}
        <div className="grid grid-cols-2 gap-1.5 px-2">
          {[
            { name: "Director", face: FACES[9] },
            { name: "Nia", face: FACES[4] },
          ].map((p) => (
            <div key={p.name} className="relative aspect-[3/4] overflow-hidden rounded-lg bg-black">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.face} alt="" loading="lazy" className="h-full w-full object-cover" />
              <span className="absolute bottom-1 left-1 rounded bg-black/55 px-1.5 py-0.5 text-[9px] font-semibold backdrop-blur">
                {p.name}
              </span>
            </div>
          ))}
        </div>

        {/* Shared script */}
        <div className="mx-2 mt-2 flex-1 overflow-hidden rounded-xl border border-[#2a2a3e] bg-[#f5f1e8] px-3 py-2 font-mono text-[9.5px] leading-relaxed text-[#1a1a1a]">
          <p className="mb-1 flex items-center justify-between font-sans text-[9px] font-semibold uppercase tracking-wider text-[#6b6b6b]">
            <span>Sides · page 2 of 4</span>
            <span>Scene 7</span>
          </p>
          <p className="text-center font-bold">JORDAN</p>
          <p className="px-3">You said you&apos;d be back by the water.</p>
          <p className="mt-1 text-center font-bold">MAYA</p>
          <p className="rounded bg-[#14b8a6]/25 px-3">I was. You just weren&apos;t looking for me.</p>
          <p className="mt-1 text-center font-bold">JORDAN</p>
          <p className="px-3">(beat) Then look at me now.</p>
          <p className="mt-1 text-center font-bold">MAYA</p>
          <p className="px-3 text-[#6b6b6b]">I&apos;ve been looking at you the whole time.</p>
          <p className="mt-1 text-center font-bold text-[#6b6b6b]">JORDAN</p>
          <p className="px-3 text-[#6b6b6b]">Then why does it feel like you left?</p>
          <p className="mt-1 text-center text-[#6b6b6b]">(She turns toward the river.)</p>
        </div>

        {/* Materials + lobby */}
        <div className="flex items-center gap-1.5 px-2 pb-2.5 pt-2 text-[10px]">
          <span className="flex items-center gap-1 rounded-full bg-[#1e1e2e] px-2 py-1.5">
            <ImageIcon className="h-3 w-3 text-[#a78bfa]" aria-hidden /> Headshot
          </span>
          <span className="flex items-center gap-1 rounded-full bg-[#1e1e2e] px-2 py-1.5">
            <FileText className="h-3 w-3 text-[#a78bfa]" aria-hidden /> Resume
          </span>
          <span className="ml-auto flex items-center gap-1 rounded-full bg-[#14b8a6]/15 px-2 py-1.5 font-semibold text-[#14b8a6]">
            <Users className="h-3 w-3" aria-hidden /> 3 in lobby
          </span>
        </div>
      </div>
    </PhoneFrame>
  );
}
