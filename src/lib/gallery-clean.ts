// Clean (unwatermarked) preview keys for galleries with watermark_previews off.
// Pure helpers, so the key rules can be unit-tested without sharp.
//
// Clean copies get NEW keys rather than overwriting the watermarked ones: the
// public bucket is cached hard (CDN + browsers), and a new URL guarantees
// nobody keeps seeing the stamped version.
//
//   …/<imageId>/preview.jpg        -> …/<imageId>/preview-clean.jpg
//   …/<imageId>_thumb.jpg          -> …/<imageId>_thumb-clean.jpg

const CLEAN_SUFFIX = "-clean";

export function isCleanPreviewKey(key: string | null | undefined): boolean {
  return typeof key === "string" && /-clean\.[a-z0-9]+$/i.test(key);
}

export function cleanKeyFor(key: string): string {
  if (isCleanPreviewKey(key)) return key;
  const dot = key.lastIndexOf(".");
  const slash = key.lastIndexOf("/");
  if (dot > slash) return `${key.slice(0, dot)}${CLEAN_SUFFIX}${key.slice(dot)}`;
  return `${key}${CLEAN_SUFFIX}.jpg`;
}

export function cleanPreviewKeys(previewKey: string, thumbnailKey: string) {
  return { preview: cleanKeyFor(previewKey), thumbnail: cleanKeyFor(thumbnailKey) };
}
