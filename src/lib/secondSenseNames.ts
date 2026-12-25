// Second Sense "who already has this name": turns Apple's public song search
// into a short list. Pure, so scripts/second-sense.test.ts can pin it.

export type NameMatch = { title: string; artist: string; year: string; url: string };
export type NameResult = { exact: NameMatch[]; exactCount: number; similar: NameMatch[]; more: boolean };

export const SEARCH_LIMIT = 100;

/** Lowercase, no punctuation, and without "(feat. X)", "[Remix]" or " - Live" tails. */
export function normalizeTitle(s: string): string {
  return s
    .toLowerCase()
    .replace(/[([].*?[)\]]/g, " ")
    .replace(/\s-\s.*$/, "")
    .replace(/[’']/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function validateName(raw: unknown): string | null {
  const s = typeof raw === "string" ? raw.replace(/\s+/g, " ").trim() : "";
  return s.length >= 1 && s.length <= 120 && normalizeTitle(s) ? s : null;
}

export function summarizeNames(name: string, results: unknown): NameResult {
  const want = normalizeTitle(name);
  const seen = new Set<string>();
  const exact: NameMatch[] = [];
  const similar: NameMatch[] = [];
  const rows = Array.isArray(results) ? results : [];
  for (const r of rows as Record<string, unknown>[]) {
    const title = typeof r?.trackName === "string" ? r.trackName.slice(0, 160) : "";
    const artist = typeof r?.artistName === "string" ? r.artistName.slice(0, 160) : "";
    if (!title || !artist) continue;
    const norm = normalizeTitle(title);
    const key = `${norm}|${artist.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const url = typeof r.trackViewUrl === "string" && /^https:\/\/(music|itunes)\.apple\.com\//.test(r.trackViewUrl) ? r.trackViewUrl : "";
    const year = typeof r.releaseDate === "string" ? r.releaseDate.slice(0, 4) : "";
    (norm === want ? exact : similar).push({ title, artist, year, url });
  }
  return { exact: exact.slice(0, 12), exactCount: exact.length, similar: similar.slice(0, 5), more: rows.length >= SEARCH_LIMIT };
}
