import { NextResponse } from "next/server";
import { getSupabaseCatalogReader } from "@/lib/supabase/admin";
import { parseArtistId, QR_HOST } from "@/lib/creatorKit";

// Permanent short link printed inside every creator QR code (see
// src/lib/creatorKit.ts). Resolves the artist's page address at scan time, so
// a renamed page never breaks a printed code. Unknown or unpublished artists
// fall back to /artists rather than a dead end.
export const runtime = "nodejs";
export const revalidate = 300;

export async function GET(_req: Request, props: { params: Promise<{ id: string }> }) {
  const { id: raw } = await props.params;
  const id = parseArtistId(raw);
  let dest = `${QR_HOST}/artists`;
  if (id) {
    const { data } = await getSupabaseCatalogReader()
      .from("artists")
      .select("slug, is_published")
      .eq("id", id)
      .maybeSingle();
    const row = data as { slug?: string; is_published?: boolean } | null;
    if (row?.slug && row.is_published) {
      dest = `${QR_HOST}/artists/${encodeURIComponent(row.slug)}?utm_source=qr&utm_medium=creator_kit`;
    }
  }
  return NextResponse.redirect(dest, 307);
}
