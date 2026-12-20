// TEMPORARY diagnostic (branch diag/vision-probe, never merged).
// Probes Workers AI vision models on a known image. No secrets returned.
import { NextResponse } from "next/server";
import { readCloudflareCreds } from "@/lib/cloudflareCreds";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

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
  const chat = (max: number) => ({
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: PROMPT },
          { type: "image_url", image_url: { url: dataUri } },
        ],
      },
    ],
    max_tokens: max,
    temperature: 0,
  });

  const variants: Record<string, [string, Record<string, unknown>]> = {
    moondream_caption: ["@cf/moondream/moondream3.1-9B-A2B", { task: "caption", image: dataUri }],
    llama4scout: ["@cf/meta/llama-4-scout-17b-16e-instruct", chat(32)],
    gemma3: ["@cf/google/gemma-3-12b-it", chat(32)],
    mistral31: ["@cf/mistralai/mistral-small-3.1-24b-instruct", chat(32)],
    llama32vision: ["@cf/meta/llama-3.2-11b-vision-instruct", chat(32)],
  };
  const out: Record<string, unknown> = { image: { status: imgRes.status, mime, bytes: buf.length } };
  await Promise.all(
    Object.entries(variants).map(async ([name, [model, body]]) => {
      const t = Date.now();
      try {
        const r = await fetch(
          `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify(body),
            cache: "no-store",
          },
        );
        const text = await r.text();
        out[name] = { status: r.status, ms: Date.now() - t, body: text.slice(0, 900) };
      } catch (e) {
        out[name] = { error: String(e), ms: Date.now() - t };
      }
    }),
  );
  return NextResponse.json(out);
}
