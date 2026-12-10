// Song links (Karl, 10 Dec 2026): "a link system to copy song links for the
// MM Talent page to upload music there."
//
// One place decides a song's public link, so the player's share button, the
// Drop's song picker and the Drop's own validator (meloriReleasePath in
// creativeRoles.ts, which accepts /music) always agree. Every song is
// /music/<id>:
//   * a Studio upload (uuid) has its own page there;
//   * a catalog song (number) forwards to its album, /albums/<release slug>
//     (src/app/music/[id]/page.tsx), so the player needs no slug to share it.

export const MELORI_ORIGIN = "https://melorimusic.org";

// sourceType mirrors the player's: "voice" (host clips) and anything unknown
// get no link.
export type SongRef = { sourceType?: string; id: number | string; src?: string };

export function songPath(s: SongRef): string | null {
  // Host clips (Karl Ray / Jade station IDs) are not songs.
  if (s.src) return null;
  const id = String(s.id);
  if (s.sourceType && s.sourceType !== "legacy" && s.sourceType !== "studio") return null;
  if (s.sourceType === "studio") {
    return /^[0-9a-f-]{36}$/i.test(id) ? `/music/${id}` : null;
  }
  return /^\d+$/.test(id) ? `/music/${id}` : null;
}

// What the share sheet gets for a song.
export function songShare(s: SongRef & { title: string; artistName: string | null }) {
  const path = songPath(s);
  if (!path) return null;
  const by = s.artistName ? ` by ${s.artistName}` : "";
  return {
    url: songUrl(path),
    title: s.title,
    text: `Listen to "${s.title}"${by} on Melori.`,
  };
}

export function songUrl(path: string): string {
  return `${MELORI_ORIGIN}${path}`;
}

// Copy to the clipboard, with a fallback for browsers (and app webviews) where
// the async Clipboard API is missing or refused. Returns whether it worked.
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the textarea trick */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}
