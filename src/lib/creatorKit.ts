// Creator kit (Karl, 8 Dec 2026): "anyone who joins would receive a QR code
// and welcome message to their email" so new members can share a QR that
// takes people straight to them and their music.
//
// The QR never encodes the artist's page address. It encodes a permanent
// short link by artist id, /go/artist/<id>, which redirects to whatever the
// page address is today. A printed flyer or sticker keeps working even if the
// artist renames their page later.

import QRCode from "qrcode";

/** Always the production host: a QR printed from a preview must still work. */
export const QR_HOST = "https://melorimusic.org";

export function artistShortLink(artistId: number): string {
  return `${QR_HOST}/go/artist/${artistId}`;
}

export function artistQrImageUrl(artistId: number): string {
  return `${QR_HOST}/api/qr/artist/${artistId}`;
}

export function creatorKitUrl(slug: string): string {
  return `${QR_HOST}/artists/${encodeURIComponent(slug)}/kit`;
}

/** Parses the id segment of /go/artist/<id> and /api/qr/artist/<id>. */
export function parseArtistId(raw: string): number | null {
  if (!/^\d{1,9}$/.test(raw)) return null;
  const n = Number(raw);
  return n > 0 ? n : null;
}

/**
 * The QR as a PNG. Black on white with a quiet zone: the highest-contrast
 * pairing scans reliably from phones, flyers and screens alike. Error
 * correction "M" survives a scuffed sticker without making the code dense.
 */
export async function artistQrPng(artistId: number, size = 1024): Promise<Buffer> {
  return QRCode.toBuffer(artistShortLink(artistId), {
    type: "png",
    errorCorrectionLevel: "M",
    margin: 4,
    width: size,
    color: { dark: "#000000", light: "#ffffff" },
  });
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export interface CreatorWelcome {
  name: string;
  artistId: number;
  slug: string;
}

export function creatorWelcomeSubject(name: string): string {
  return `Welcome to Melori, ${name}. Here's your QR code`;
}

/** Plain-text version, so the email reads well everywhere. */
export function creatorWelcomeText({ name, artistId, slug }: CreatorWelcome): string {
  return [
    `Welcome to Melori, ${name}!`,
    "",
    "Your artist page is live. Anyone who scans your QR code lands right on your page and your music.",
    "",
    `Your page: ${artistShortLink(artistId)}`,
    `Your QR code (download it): ${artistQrImageUrl(artistId)}`,
    `Your creator kit: ${creatorKitUrl(slug)}`,
    "",
    "Three ways to use it:",
    "1. Put it on your phone's lock screen or story so people can scan it at shows.",
    "2. Print it on flyers, CD sleeves, merch tags or business cards.",
    "3. Post it with \"Scan to hear my music on Melori\".",
    "",
    "Tip: every ♪ like on your songs shows on your page. Ask your fans to tap it.",
    "",
    "Glad you're here,",
    "Karl Ray, Melori Music",
  ].join("\n");
}

export function creatorWelcomeHtml({ name, artistId, slug }: CreatorWelcome): string {
  const n = escapeHtml(name);
  const link = artistShortLink(artistId);
  const qr = artistQrImageUrl(artistId);
  const kit = creatorKitUrl(slug);
  return `
  <div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a;">
    <h1 style="font-size:22px;margin:0 0 12px;">Welcome to Melori, ${n}!</h1>
    <p style="font-size:15px;line-height:1.6;margin:0 0 20px;">Your artist page is live. Anyone who scans your QR code lands right on your page and your music.</p>
    <p style="text-align:center;margin:0 0 8px;">
      <a href="${link}"><img src="${qr}" width="240" height="240" alt="QR code for ${n} on Melori" style="display:inline-block;border:0;width:240px;height:240px;" /></a>
    </p>
    <p style="text-align:center;font-size:13px;color:#666;margin:0 0 24px;">Scan to hear ${n} on Melori</p>
    <p style="text-align:center;margin:0 0 28px;">
      <a href="${kit}" style="display:inline-block;background:#ff5500;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 24px;border-radius:9999px;">Open your creator kit</a>
    </p>
    <p style="font-size:15px;font-weight:600;margin:0 0 8px;">Three ways to use it</p>
    <ol style="font-size:15px;line-height:1.6;margin:0 0 20px;padding-left:20px;">
      <li>Put it on your phone's lock screen or story so people can scan it at shows.</li>
      <li>Print it on flyers, CD sleeves, merch tags or business cards.</li>
      <li>Post it with "Scan to hear my music on Melori".</li>
    </ol>
    <p style="font-size:14px;line-height:1.6;margin:0 0 20px;">Tip: every <span style="color:#ff5500;">♪</span> like on your songs shows on your page. Ask your fans to tap it.</p>
    <p style="font-size:13px;line-height:1.6;color:#666;margin:0 0 4px;">Your page: <a href="${link}" style="color:#ff5500;">${link}</a></p>
    <p style="font-size:13px;line-height:1.6;color:#666;margin:0 0 24px;">Glad you're here,<br/>Karl Ray, Melori Music</p>
  </div>`;
}
