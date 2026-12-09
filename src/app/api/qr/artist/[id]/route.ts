import { artistQrPng, parseArtistId } from "@/lib/creatorKit";

// The creator QR as a PNG (?size=256..2048, default 1024). It only encodes the
// permanent short link, so it can be cached for a long time; ?download=1 makes
// browsers save it with a friendly filename.
export const runtime = "nodejs";

export async function GET(req: Request, props: { params: Promise<{ id: string }> }) {
  const { id: raw } = await props.params;
  const id = parseArtistId(raw);
  if (!id) return new Response("not found", { status: 404 });
  const url = new URL(req.url);
  const size = Math.min(2048, Math.max(256, Number(url.searchParams.get("size")) || 1024));
  const png = await artistQrPng(id, size);
  const headers: Record<string, string> = {
    "Content-Type": "image/png",
    "Cache-Control": "public, max-age=86400, s-maxage=31536000, immutable",
  };
  if (url.searchParams.get("download") === "1") {
    headers["Content-Disposition"] = `attachment; filename="melori-qr-${id}.png"`;
  }
  return new Response(new Uint8Array(png), { headers });
}
