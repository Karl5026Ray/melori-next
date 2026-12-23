// Which child does each photo belong to? Pure, so it can be tested.
//
// The camera's order decides: a photographed student card starts that child, and
// every photo after it is theirs until the next card. Recomputed from the whole
// list each time, so a file that arrives late, a reload, or a fix by hand all
// lead to the same answer.

export interface Shot {
  path: string; // inside the watched folder
  taken: string; // EXIF time, "" when the camera gave none
  modified: number;
  card: string | null; // student id read from a card, "?" for a card not on the list
}

export function byCameraOrder(a: Shot, b: Shot): number {
  const time = a.taken && b.taken ? a.taken.localeCompare(b.taken) : a.modified - b.modified;
  return time || a.path.localeCompare(b.path, undefined, { numeric: true });
}

/** `fixes`: photo path → student id, "from this photo until the next card". */
export function assign(shots: Shot[], fixes: Record<string, string>): Map<string, string | null> {
  const out = new Map<string, string | null>();
  let current: string | null = null;
  for (const shot of [...shots].sort(byCameraOrder)) {
    if (shot.card) current = shot.card === "?" ? null : shot.card;
    if (fixes[shot.path]) current = fixes[shot.path];
    if (!shot.card) out.set(shot.path, current);
  }
  return out;
}

/** Name on Melori: capture time first ("090003010-IMG_0001.JPG"), so two cameras
 *  that both shot an IMG_0001 never collide and photos list in shooting order. */
export function uploadName(shot: Shot): string {
  const base = shot.path.split("/").pop()!;
  const time = shot.taken.replace(/^\S*\s*/, "").replace(/\D/g, "");
  return time ? `${time}-${base}` : shot.path.split("/").join("-");
}

/** EXIF DateTimeOriginal + sub-seconds. Camera numbers wrap at 9999; time doesn't. */
export function exifTaken(buffer: ArrayBuffer): string {
  try {
    const v = new DataView(buffer);
    if (v.getUint16(0) !== 0xffd8) return "";
    for (let o = 2; o < v.byteLength - 10; ) {
      const marker = v.getUint16(o);
      if (marker === 0xffe1 && v.getUint32(o + 4) === 0x45786966) {
        const base = o + 10;
        const le = v.getUint16(base) === 0x4949;
        const u32 = (p: number) => v.getUint32(base + p, le);
        const find = (dir: number, tag: number) => {
          for (let i = 0, n = v.getUint16(base + dir, le); i < n; i++) {
            const e = dir + 2 + i * 12;
            if (v.getUint16(base + e, le) === tag) return e;
          }
          return 0;
        };
        const text = (e: number) => {
          if (!e) return "";
          const n = u32(e + 4);
          const at = n > 4 ? u32(e + 8) : e + 8;
          let s = "";
          for (let i = 0; i < n - 1; i++) s += String.fromCharCode(v.getUint8(base + at + i));
          return s.trim();
        };
        const exif = find(u32(4), 0x8769);
        if (!exif) return "";
        const dir = u32(exif + 8);
        const when = text(find(dir, 0x9003));
        return when && `${when}.${text(find(dir, 0x9291)).padEnd(3, "0")}`;
      }
      if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) return "";
      o += 2 + v.getUint16(o + 2);
    }
  } catch {
    // Not readable: fall back to the file's own time.
  }
  return "";
}
