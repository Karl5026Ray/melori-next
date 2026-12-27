"use client";

import { CinemaChat } from "@/components/social/cinema/CinemaChat";
import { CinemaRoomCanvas } from "@/components/social/cinema/CinemaRoomCanvas";
import { CinemaStage } from "@/components/social/cinema/CinemaStage";
import { CinemaVoiceCircles } from "@/components/social/cinema/CinemaVoiceCircles";
import { HOME_PLACEHOLDERS } from "@/lib/homeDoor";
import { imgAt } from "@/lib/img";
import RoomPhone, { line, person } from "./RoomPhone";

// What a Cinema room looks like from inside: the room's own components with
// Karl's artists in the seats and a still from his WOE film on the shared
// screen (see RoomPhone).

const SEATS = [
  person("karl", { role: "host", is_speaking: true }),
  person("kaiel", { role: "speaker" }),
  person("gloria", { role: "speaker", is_muted: true }),
];
const AUDIENCE = [person("rah"), person("shadai")];
const CHAT = [
  line("kaiel", "Patrice did NOT just say that 😭"),
  line("shadai", "this soundtrack though"),
  line("rah", "Carter is in trouble"),
  line("karl", "wait for the ending 👀"),
];

export default function CinemaPhoneSample() {
  return (
    <RoomPhone
      label="Sample screen: a Cinema premiere on a phone"
      title="WOE · Episode 101"
      meta="2 listening · 3 on stage · Karl Ray"
      testId="cinema-sample"
    >
      <CinemaRoomCanvas
        screen={
          <div className="flex h-full min-h-0 flex-1 overflow-hidden rounded-2xl border border-melori-border bg-black">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imgAt(HOME_PLACEHOLDERS.woeFilm, 640)} alt="" className="h-full w-full object-cover" loading="lazy" />
          </div>
        }
        seats={<CinemaStage seats={SEATS} levels={{ karl: 0.5 }} />}
        audience={<CinemaVoiceCircles audience={AUDIENCE} />}
        chat={<CinemaChat comments={CHAT} />}
      />
    </RoomPhone>
  );
}
