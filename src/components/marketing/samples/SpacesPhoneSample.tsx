"use client";

import { SpacesChat } from "@/components/social/spaces/SpacesChat";
import { SpacesListeners } from "@/components/social/spaces/SpacesListeners";
import { SpacesStage } from "@/components/social/spaces/SpacesStage";
import RoomPhone, { line, person } from "./RoomPhone";

// What a Space looks like from inside: the room's own components with Karl's
// artists in the seats (see RoomPhone).

const STAGE = [
  person("karl", { role: "host", is_speaking: true }),
  person("kaiel", { role: "speaker" }),
  person("gloria", { role: "speaker", is_muted: true }),
  person("rah", { role: "speaker" }),
];
const LISTENERS = [person("shadai", { has_raised_hand: true })];
const CHAT = [
  line("rah", "play the second verse again 🔥"),
  line("shadai", "that hook is stuck in my head"),
  line("kaiel", "one more time for the bridge"),
];
const ignore = () => {};

export default function SpacesPhoneSample() {
  return (
    <RoomPhone
      label="Sample screen: a live Space on a phone"
      title="Late Night Writing Room"
      meta="1 listening · 4 on stage · Karl Ray"
      testId="spaces-sample"
    >
      <SpacesStage speakers={STAGE} hostId="karl" levels={{ karl: 0.5 }} onSelect={ignore} />
      <SpacesListeners listeners={LISTENERS} onSelect={ignore} onShowAll={ignore} />
      <SpacesChat messages={CHAT} />
    </RoomPhone>
  );
}
