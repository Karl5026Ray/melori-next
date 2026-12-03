// Karl Ray's profile page (/karlray) — the founder's page, his link-in-bio,
// and (since 2026-10-17) the home of the Melori mission statement.
//
// One place for the IDs and links the page, the M menu and the redirects
// share, so a renamed gallery is a one-line fix.

/** Karl's profile id (profiles.id) — owner of the portfolio gallery. */
export const KARL_PROFILE_ID = "ad930dea-5192-48ed-b4ae-cfeefd43e01f";

/** His portfolio gallery (no password). Every "Photography" entry point opens it. */
export const PORTFOLIO_GALLERY_SLUG = "karl-ray-photography-477a15ee";
export const PORTFOLIO_URL = `/gallery/${PORTFOLIO_GALLERY_SLUG}`;

export const KARL_PROFILE_PATH = "/karlray";

/** Amazon author page — lists every book in every series. */
export const BOOKS_URL = "https://www.amazon.com/author/karlraybooks";

/**
 * RELAUNCH on Amazon Music, US storefront. Karl's share link came from the
 * .com.au store; same album id, but US fans would land in the Australian
 * catalog.
 */
export const RELAUNCH_URL = "https://music.amazon.com/albums/B0HKNBB2PQ";

/** His artist profile on Melori (songs streamed on the platform). */
export const KARL_ARTIST_PATH = "/artists/karl-ray";

/**
 * Old Morocco trip-updates path (feed removed 2026-11-17). It only redirects
 * to the trip page below; kept so shared links and the /karlray button work.
 */
export const MOROCCO_PATH = "/karlray/morocco";

/** The trip's support page (story, budget, album tiers): public/morocco.html. */
export const MOROCCO_SUPPORT_URL = "/morocco";

/** Karl Ray Photography's booking line (Google Voice, chosen 2026-12). */
export const PHOTO_PHONE_DISPLAY = "(219) 440-4694";
export const PHOTO_PHONE_TEL = "+12194404694";

/** What Karl Ray Photography shoots — shown on the portfolio and in its schema. */
export const PHOTO_SERVICES = [
  "Weddings",
  "Headshots",
  "Family & portrait sessions",
  "Events",
  "Real estate",
  "Theater & stage",
  "Fashion & runway",
  "Group Portrait Day for churches and schools",
] as const;

/**
 * schema.org ProfessionalService for the portfolio page. This is what lets
 * Google (and the assistants that read it) answer "photographer in Chicago"
 * or "call Karl Ray Photography" with the right name and number.
 *
 * Every fact here is printed on the portfolio page itself (PortfolioInfo) —
 * Google treats structured data that disagrees with the visible page as spam.
 * No street address: the studio is Karl's home, so it is city-level only.
 */
export function photographyJsonLd(origin: string): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "ProfessionalService",
    "@id": `${origin}/photography#business`,
    name: "Karl Ray Photography",
    description:
      "Chicago photographer since 2008 — weddings, headshots, portraits, events, real estate, theater and fashion.",
    url: `${origin}${PORTFOLIO_URL}`,
    telephone: PHOTO_PHONE_TEL,
    founder: { "@type": "Person", name: "Karl Ray" },
    address: {
      "@type": "PostalAddress",
      addressLocality: "Chicago",
      addressRegion: "IL",
      addressCountry: "US",
    },
    areaServed: [
      { "@type": "City", name: "Chicago" },
      { "@type": "AdministrativeArea", name: "Chicagoland" },
    ],
    knowsAbout: [...PHOTO_SERVICES],
    makesOffer: PHOTO_SERVICES.map((s) => ({
      "@type": "Offer",
      itemOffered: { "@type": "Service", name: `${s} photography`.replace("photography photography", "photography") },
    })),
  };
}
