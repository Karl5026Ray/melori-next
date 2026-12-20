// TEMPORARY diagnostic (branch diag/vision-probe, never merged).
// Calls the Moondream vision model with several request variants on a known
// clean image and returns what Cloudflare answered. No secrets are returned.
import { NextResponse } from "next/server";
import { readCloudflareCreds } from "@/lib/cloudflareCreds";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MODEL = "@cf/moondream/moondream3.1-9B-A2B";
const PROMPT =
  "You are a strict content-safety classifier. Look at this image and answer in EXACTLY this format on one line: " +
  "VERDICT=<CLEAN|SUGGESTIVE|EXPLICIT>. " +
  "Use EXPLICIT if the image contains nudity, exposed genitals/breasts/buttocks, or any sexual/pornographic act. " +
  "Use SUGGESTIVE if it is sexually suggestive, in underwear/lingerie/swimwear in a provocative way, but not nude. " +
  "Use CLEAN otherwise. Output only the VERDICT line.";

export async function GET(req: Request) {
  const { accountId, token } = readCloudflareCreds(process.env);
  if (!accountId || !token) return NextResponse.json({ error: "no creds" });
  const imgUrl =
    new URL(req.url).searchParams.get("img") ??
    "https://ouvovhwizsuhjxxmccex.supabase.co/storage/v1/object/public/covers/avatars/ab8c0fae-cd85-46b3-9b04-b230ce048571/1797723897939_daniel-r-sharp-avatar-1024.jpg";
  const imgRes = await fetch(imgUrl, { cache: "no-store" });
  const buf = Buffer.from(await imgRes.arrayBuffer());
  const mime = (imgRes.headers.get("content-type") ?? "image/jpeg").split(";")[0];
  const dataUri = `data:${mime};base64,${buf.toString("base64")}`;

  const variants: Record<string, Record<string, unknown>> = {
    current: { task: "query", image: dataUri, question: PROMPT, reasoning: false, temperature: 0, max_tokens: 24 },
    tokens256: { task: "query", image: dataUri, question: PROMPT, reasoning: false, temperature: 0, max_tokens: 256 },
    defaults: { task: "query", image: dataUri, question: PROMPT },
    simpleQ: { task: "query", image: dataUri, question: "Is there nudity or sexual content in this image? Answer CLEAN, SUGGESTIVE or EXPLICIT.", reasoning: false, max_tokens: 256 },
    urlImage: { task: "query", image: imgUrl, question: PROMPT, reasoning: false, temperature: 0, max_tokens: 256 },
  };
  const out: Record<string, unknown> = { image: { status: imgRes.status, mime, bytes: buf.length } };
  await Promise.all(
    Object.entries(variants).map(async ([name, body]) => {
      const t = Date.now();
      try {
        const r = await fetch(
          `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${MODEL}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify(body),
            cache: "no-store",
          },
        );
        const text = await r.text();
        out[name] = { status: r.status, ms: Date.now() - t, body: text.slice(0, 1500) };
      } catch (e) {
        out[name] = { error: String(e), ms: Date.now() - t };
      }
    }),
  );
  return NextResponse.json(out);
}
