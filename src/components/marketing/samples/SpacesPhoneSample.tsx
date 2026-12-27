"use client";

import { SpacesChat } from "@/components/social/spaces/SpacesChat";
import { SpacesListeners } from "@/components/social/spaces/SpacesListeners";
import { SpacesStage } from "@/components/social/spaces/SpacesStage";
import RoomPhone, { line, person } from "./RoomPhone";

// What a Space looks like from inside: the room's own components, with Karl
// hosting the four people in the photos beside it (Karl, 26 Dec 2026).

const STAGE = [
  person("karl", { role: "host" }),
  person("renee", { role: "speaker" }),
  person("marcus", { role: "speaker", is_speaking: true }),
  person("jaylen", { role: "speaker" }),
  person("gwen", { role: "speaker", is_muted: true }),
];
const LISTENERS = [person("kaiel"), person("gloria"), person("rah"), person("shadai", { has_raised_hand: true })];
const CHAT = [
  line("jaylen", "play the second verse again 🔥"),
  line("renee", "that hook is stuck in my head"),
  line("shadai", "one more time for the bridge"),
];
const ignore = () => {};

export default function SpacesPhoneSample() {
  return (
    <RoomPhone
      label="Sample screen: a live Space on a phone"
      title="Late Night Writing Room"
      meta="4 listening · 5 on stage · Karl Ray"
      testId="spaces-sample"
    >
      <SpacesStage speakers={STAGE} hostId="karl" levels={{ marcus: 0.5 }} onSelect={ignore} />
      <SpacesListeners listeners={LISTENERS} onSelect={ignore} onShowAll={ignore} />
      <SpacesChat messages={CHAT} />
    </RoomPhone>
  );
}
