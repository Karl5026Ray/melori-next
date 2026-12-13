// IndexNow: tells Bing (and Yandex, Seznam, Naver) the moment pages exist or
// change, instead of waiting for a crawl. Bing is what Copilot answers from and
// what Alexa uses for web questions, so this is the cheapest way to get Melori
// in front of both.
//
// The key is public by design: IndexNow proves ownership by fetching
// https://melorimusic.org/<KEY>.txt (public/<KEY>.txt) and comparing.

export const INDEXNOW_KEY = "383256d66ab20fb018bd849d54d7d3dc";
export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";
export const PRODUCTION_HOST = "melorimusic.org";

/** One protocol request carries at most 10,000 URLs. */
export const INDEXNOW_MAX_URLS = 10_000;

export type IndexNowPayload = {
  host: string;
  key: string;
  keyLocation: string;
  urlList: string[];
};

/**
 * The submission for a set of URLs: production-host URLs only, deduplicated,
 * capped. Returns null when there is nothing to send.
 */
export function buildIndexNowPayload(urls: string[]): IndexNowPayload | null {
  const seen = new Set<string>();
  for (const u of urls) {
    try {
      const parsed = new URL(u);
      if (parsed.protocol === "https:" && parsed.hostname === PRODUCTION_HOST) seen.add(parsed.toString());
    } catch {
      // not a URL; skip
    }
    if (seen.size >= INDEXNOW_MAX_URLS) break;
  }
  if (seen.size === 0) return null;
  return {
    host: PRODUCTION_HOST,
    key: INDEXNOW_KEY,
    keyLocation: `https://${PRODUCTION_HOST}/${INDEXNOW_KEY}.txt`,
    urlList: [...seen],
  };
}
