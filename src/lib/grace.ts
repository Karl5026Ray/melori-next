// Taste & Grace on Melori (Karl, 1 Jan 2027): Grace's page at /grace, one
// episode added per day, and her meal planner. Pure helpers; no server imports.

export const GRACE_PATH = "/grace";
export const GRACE_PLANNER_PATH = "/grace/meal-planner";
export const GRACE_CHANNEL_URL = "https://www.youtube.com/@TasteAndGraceKitchen";
export const GRACE_FEED_URL =
  "https://www.youtube.com/feeds/videos.xml?channel_id=UC1pkWvCwgUvRCseicdjhfAg";
export const GRACE_GOAL = 10_000;

export interface GraceEpisode {
  dish: number;
  youtube_id: string;
  price: number;
  title: string;
}

/** The channel's Shorts page: the backup when YouTube's feed is down (it was on 1 Jan 2027). */
export const GRACE_SHORTS_URL = `${GRACE_CHANNEL_URL}/shorts?hl=en&gl=US`;

const unescapeXml = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&");

// Only titles shaped like the show's own ("Dish #7: Jerk Chicken ($16) | Taste
// & Grace") count, so a trailer on the channel never lands on the page.
function toEpisodes(found: [id: string, title: string][]): GraceEpisode[] {
  const byDish = new Map<number, GraceEpisode>();
  for (const [id, title] of found) {
    const m = title.match(/^\s*Dish #(\d+):\s*(.+?)\s*\(\$(\d+)\)/);
    if (m && Number(m[1]) > 0 && !byDish.has(Number(m[1]))) {
      byDish.set(Number(m[1]), { dish: Number(m[1]), youtube_id: id, title: m[2], price: Number(m[3]) });
    }
  }
  return [...byDish.values()].sort((x, y) => x.dish - y.dish);
}

/** Episodes in the channel's public feed (XML). */
export function parseGraceFeed(xml: string): GraceEpisode[] {
  return toEpisodes(
    [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].flatMap(([, entry]): [string, string][] => {
      const id = entry.match(/<yt:videoId>([A-Za-z0-9_-]{11})<\/yt:videoId>/)?.[1];
      const title = entry.match(/<title>([\s\S]*?)<\/title>/)?.[1];
      return id && title ? [[id, unescapeXml(title)]] : [];
    }),
  );
}

/** Episodes listed in the data inside the channel's Shorts page (HTML). */
export function parseGraceShortsPage(html: string): GraceEpisode[] {
  const re = /"shorts-shelf-item-([A-Za-z0-9_-]{11})","accessibilityText":("(?:[^"\\]|\\.)*")/g;
  return toEpisodes(
    [...html.matchAll(re)].flatMap(([, id, json]): [string, string][] => {
      try {
        return [[id, JSON.parse(json) as string]];
      } catch {
        return [];
      }
    }),
  );
}

const DAY = 86_400_000;

/** One per day after the last one queued, and never in the past. */
export function queueDaily(
  fresh: GraceEpisode[],
  lastQueued: string | null,
  now: Date,
): (GraceEpisode & { goes_live_at: string })[] {
  let slot = lastQueued ? new Date(lastQueued).getTime() : now.getTime() - DAY;
  return fresh.map((e) => {
    slot = Math.max(slot + DAY, now.getTime());
    return { ...e, goes_live_at: new Date(slot).toISOString() };
  });
}
