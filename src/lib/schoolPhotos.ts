import { createHmac, randomInt, timingSafeEqual } from "crypto";

// School picture-day photos: one private album per child, opened with a code.
// Table notes: supabase/migrations/122_school_photos.sql.

export const SCHOOL_BUCKET = "gallery-originals"; // private
export const SCHOOL_COOKIE = "school_album";
export const SCHOOL_COOKIE_PATH = "/api/photos";
export const SCHOOL_SESSION_SECONDS = 60 * 60 * 12;
export const VIEW_LINK_SECONDS = 10 * 60;
export const DOWNLOAD_LINK_SECONDS = 2 * 60;

export type PhotoStatus = "hidden" | "proof" | "download";
export const PHOTO_STATUSES: readonly PhotoStatus[] = ["hidden", "proof", "download"];

// No I, O, 0 or 1: parents read these off a printed slip.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 10; // 50 bits, too many to guess

export function newCode(): string {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}

/** "abcde-fghjk" → "ABCDEFGHJK"; null when it can't be a code. */
export function normalizeCode(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 40) return null;
  const code = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return code.length === CODE_LENGTH && [...code].every((c) => ALPHABET.includes(c)) ? code : null;
}

export function displayCode(code: string): string {
  return `${code.slice(0, 5)}-${code.slice(5)}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

type FileKind = "source" | "original.jpg" | "preview.jpg" | "thumb.jpg";
export const FILE_KINDS: readonly FileKind[] = ["source", "original.jpg", "preview.jpg", "thumb.jpg"];
// Keyed by photo, not by child, so moving a photo between children moves no files.
export function photoKey(photoId: string, kind: FileKind): string {
  return `school/${photoId}/${kind}`;
}

function sign(albumId: string, code: string, expires: number): string {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  return createHmac("sha256", secret).update(`school-album:${albumId}:${code}:${expires}`).digest("hex");
}

/** Cookie value. Bound to the code, so giving a child a new code ends old visits. */
export function albumToken(albumId: string, code: string, now = Date.now()): string {
  const expires = Math.floor(now / 1000) + SCHOOL_SESSION_SECONDS;
  return `${albumId}.${expires}.${sign(albumId, code, expires)}`;
}

export function tokenAlbumId(token: string | undefined): string | null {
  const id = token?.split(".")[0];
  return isUuid(id) ? id : null;
}

export function isTokenValid(token: string | undefined, albumId: string, code: string, now = Date.now()): boolean {
  const [id, exp, mac, extra] = (token ?? "").split(".");
  const expires = Number(exp);
  if (extra !== undefined || id !== albumId || !mac || !Number.isInteger(expires) || expires * 1000 <= now) return false;
  const expected = Buffer.from(sign(albumId, code, expires));
  const given = Buffer.from(mac);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function isAlbumOpen(album: { is_active: boolean; expires_at: string }, now = Date.now()): boolean {
  return album.is_active && new Date(album.expires_at).getTime() > now;
}

/** Text from a form or file, trimmed to one line and a maximum length. */
export function cleanText(value: unknown, max: number): string {
  // eslint-disable-next-line no-control-regex
  return typeof value === "string" ? value.replace(/[\x00-\x1f\x7f]+/g, " ").trim().slice(0, max) : "";
}
