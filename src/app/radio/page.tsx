import type { Metadata } from "next";
import FeatureTeaser from "@/components/marketing/FeatureTeaser";

export const metadata: Metadata = {
  alternates: { canonical: "/radio" },
  title: "Radio — the non-stop Melori mix",
  description:
    "Melori Radio plays the catalog end to end — independent artists, no ads, nothing to buy. Free to every member.",
  openGraph: {
    title: "Radio — the non-stop Melori mix",
    description:
      "A continuous mix of the Melori catalog. Independent artists, no ads. Free to every member.",
    images: ["/images/og-card.png"],
  },
};

export default function RadioTeaserPage() {
  return (
    <FeatureTeaser
      self="/radio"
      eyebrow="Radio"
      title="Press play and leave it on"
      lede="Radio is the Melori catalog running end to end. Independent artists, one after another, with nothing to buy and nothing interrupting it."
      points={[
        {
          title: "Free to every member",
          body: "There is no paid tier for listening. An account is the whole price.",
        },
        {
          title: "Hosts, not ads",
          body: "Karl Ray and Jade introduce the artists between records. Nothing is sold to you mid-song.",
        },
        {
          title: "Independent only",
          body: "Everything in the mix was uploaded by the artist who made it.",
        },
      ]}
      howItWorks={[
        "Create a free account with an email and a password.",
        "Open Radio and it starts playing.",
        "Keep listening while you move around the rest of Melori.",
        "Open Shows for the full hour-long Melori Radio shows.",
        "Follow anything you like straight from the player.",
      ]}
      closing={{
        title: "The player is for members only.",
        body: "Radio plays from the members' catalog, so it starts once you're signed in. Create an account and it's playing.",
      }}
    />
  );
}
