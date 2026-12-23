// src/lib/img.ts
//
// Right-sized pictures (site audit, 23 Dec 2026). Artist uploads are full
// camera/AI originals: /artists/karl-ray pulled 84 MB on a phone because every
// cover came down at up to 12 MB to fill a 170px tile. This turns a public
// Melori image URL into Next's resizer (`/_next/image`), which sends WebP at
// the size asked for and caches it (images.minimumCacheTTL in next.config.js).
//
// It stays a URL helper, not <next/image>, so plain <img> call sites keep their
// own class names and layout. Anything the resizer can't or shouldn't touch is
// returned unchanged:
//   - hosts that aren't ours (Amazon, Google Books, YouTube, artist links)
//   - signed Storage URLs: the token changes every time, so they never cache
//   - gallery-previews: already small, and re-written in place under one key
//   - images/site/: swapped in place by Karl, so it must not be cached for long
//   - SVG and GIF

const SUPABASE_PUBLIC = "https://ouvovhwizsuhjxxmccex.supabase.co/storage/v1/object/public/";
const HIGGSFIELD = "https://d8j0ntlcm91z4.cloudfront.net/user_3C824MA2Eop0x7WxaEvQsGgjPws/";

/** Next's default widths. Any other width is rejected by /_next/image. */
export const IMG_WIDTHS = [64, 128, 256, 384, 640, 750, 828, 1200, 1920] as const;

export function canResize(raw: string | null | undefined): raw is string {
  if (!raw) return false;
  const src = local(raw);
  const path = src.split(/[?#]/)[0]!.toLowerCase();
  if (/\.(svg|gif)$/.test(path)) return false;
  if (src.startsWith(SUPABASE_PUBLIC)) {
    const key = src.slice(SUPABASE_PUBLIC.length);
    return !key.startsWith("gallery-previews/") && !key.startsWith("images/site/");
  }
  if (src.startsWith(HIGGSFIELD)) return true;
  // Files in /public. A query string would need its own allowlist entry.
  return /^\/(?!\/|_next\/|api\/)[^?#]+$/.test(src);
}

/** "https://melorimusic.org/radio/x.jpg" is the same file as "/radio/x.jpg". */
function local(src: string): string {
  return src.replace(/^https:\/\/melorimusic\.org(?=\/)/, "");
}

/** One resized URL, at the smallest allowed width that covers `width`. */
export function imgAt(src: string, width: number): string {
  if (!canResize(src)) return src;
  const w = IMG_WIDTHS.find((x) => x >= width) ?? IMG_WIDTHS[IMG_WIDTHS.length - 1]!;
  return `/_next/image?url=${encodeURIComponent(local(src))}&w=${w}&q=75`;
}

/**
 * For a file that is swapped in place under the same name (the front-door
 * photo): resized, but under an address that changes daily, so a new photo
 * shows by the next day at the latest without a deploy.
 */
export function imgToday(src: string, width: number, now: Date = new Date()): string {
  if (!src.startsWith(SUPABASE_PUBLIC)) return src;
  const w = IMG_WIDTHS.find((x) => x >= width) ?? 1920;
  return `/_next/image?url=${encodeURIComponent(`${src}?d=${now.toISOString().slice(0, 10)}`)}&w=${w}&q=75`;
}

/** `src` + `srcSet` + `sizes` for a plain <img>. `sizes` is the drawn width. */
export function imgProps(
  src: string,
  sizes: string,
): { src: string; srcSet?: string; sizes?: string } {
  if (!canResize(src)) return { src };
  return {
    src: imgAt(src, 640),
    srcSet: IMG_WIDTHS.map((w) => `${imgAt(src, w)} ${w}w`).join(", "),
    sizes,
  };
}
