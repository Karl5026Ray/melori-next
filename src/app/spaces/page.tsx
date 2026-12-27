import type { Metadata } from "next";
import FeatureTeaser from "@/components/marketing/FeatureTeaser";
import { Listeners } from "@/components/door/DoorArt";
import SpacesPhoneSample from "@/components/marketing/samples/SpacesPhoneSample";

export const metadata: Metadata = {
  alternates: { canonical: "/spaces" },
  title: "MM Spaces — live audio rooms on Melori",
  description:
    "MM Spaces is live audio on Melori. Listening sessions, writing rooms and conversations you can drop into. Free to join.",
  openGraph: {
    title: "MM Spaces — live audio rooms on Melori",
    description:
      "Live audio rooms for listening sessions, writing rooms and conversations. Free to join.",
    images: ["/images/og-card.png"],
  },
};

export default function SpacesTeaserPage() {
  return (
    <FeatureTeaser
      sample={
        <>
          {/* The same people as the homepage door (Karl, 26 Dec 2026). */}
          <Listeners sizes="160px" className="mb-5 h-[230px] w-[280px] overflow-hidden rounded-2xl sm:w-[300px]" />
          <SpacesPhoneSample />
        </>
      }
      self="/spaces"
      eyebrow="MM Spaces"
      title="Rooms you can talk in"
      lede="Spaces is live audio. Someone opens a room — a listening session, a writing room, a conversation about a record nobody else has heard yet — and you drop in and hear it happen."
      points={[
        {
          title: "Audio only",
          body: "No camera. Spaces is for the times you want to be in the room without being on screen.",
        },
        {
          title: "Ask for the mic",
          body: "You arrive listening. Raise a hand and the host can bring you up to speak.",
        },
        {
          title: "Scheduled or right now",
          body: "Rooms can go live on the spot or be put on the calendar so people can turn up for them.",
        },
      ]}
      howItWorks={[
        "Create a free account with an email and a password.",
        "Open Spaces to see what is live and what is scheduled.",
        "Join as a listener; your microphone is off until the host brings you up.",
        "Start your own room whenever you have something to play or say.",
      ]}
    />
  );
}
