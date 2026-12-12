// Site-wide schema.org structured data: who Melori is, for search engines and
// the assistants that answer from them (Siri, Alexa and Copilot lean on Bing
// and Apple's index; Google Assistant and Gemini on Google's).
//
// Emitted from the root layout so it is on every page, including the signed-out
// door that crawlers actually receive at "/". Facts only, all of them visible on
// the site: the name and logo (header/footer), the founder (/karlray), the
// social profiles the footer links, and the App Store app.

import { SITE_URL } from "@/lib/site";
import { getSocialLinks } from "@/lib/socialLinks";
import { APP_STORE_URL } from "@/lib/appLinks";
import { BOOKS_URL, KARL_PROFILE_PATH } from "@/lib/karlray";

/** The canonical production origin. Previews must not claim to be it. */
const ORG_ID = "https://melorimusic.org/#organization";

export function siteJsonLd(): Record<string, unknown> {
  const sameAs = [...getSocialLinks().map((s) => s.href), APP_STORE_URL];
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": ORG_ID,
        name: "Melori",
        alternateName: ["Melori Music", "MELORI MUSIC"],
        url: SITE_URL,
        logo: `${SITE_URL}/logo/logo.png`,
        description:
          "A free platform for independent creators: music, Melori Radio, books, live audio rooms, cinema nights and photography.",
        founder: {
          "@type": "Person",
          name: "Karl Ray",
          url: `${SITE_URL}${KARL_PROFILE_PATH}`,
          sameAs: [BOOKS_URL],
        },
        sameAs,
      },
      {
        "@type": "WebSite",
        name: "Melori",
        url: SITE_URL,
        publisher: { "@id": ORG_ID },
      },
      {
        "@type": "MobileApplication",
        name: "Melori Music",
        operatingSystem: "iOS",
        applicationCategory: "MusicApplication",
        installUrl: APP_STORE_URL,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        publisher: { "@id": ORG_ID },
      },
    ],
  };
}
