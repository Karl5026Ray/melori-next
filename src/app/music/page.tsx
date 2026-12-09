import type { Metadata } from "next";
import { unstable_rethrow } from "next/navigation";
import MusicPageClient from "@/components/MusicPageClient";
import { getReleases } from "@/lib/data";
import { getCatalogItems } from "@/lib/catalog";
import { pickRanked } from "@/lib/musicLikes";
import { getTopLikedKeys } from "@/lib/musicLikes.server";

// ISR instead of `dynamic = 'force-dynamic'` — see issue #280 and the longer
// note in src/app/page.tsx.
//
// force-dynamic made Next.js stamp `no-store` on the HTML response, which iOS
// WKWebView wrapper browsers refuse to render. On Vercel that function-set
// header cannot be overridden by next.config.js or src/proxy.ts.
//
// Safe here for the same reason as the homepage: the catalog is read through
// `getSupabaseAdmin()` and is identical for every visitor, with auth state
// resolved client-side.
export const revalidate = 60;

const description =
  "Browse every release on MELORI Music — singles, EPs, and albums from independent artists.";

export const metadata: Metadata = {
  title: "Music Catalog",
  description,
  openGraph: {
    title: "Music Catalog",
    description,
    images: ["/images/og-image.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: "Music Catalog",
    description,
    images: ["/images/og-image.png"],
  },
};

export default async function MusicPage() {
  // One catalog: admin-curated releases and artist self-uploads together.
  // getCatalogItems swallows a studio-side failure so a partial outage
  // degrades the list rather than blanking the page.
  // Rethrow Next.js control-flow errors before degrading — a bare catch here
  // swallows the static-generation bailout and prerenders an empty catalog.
  const releases = await getReleases().catch((err) => {
    unstable_rethrow(err);
    return [];
  });
  const items = await getCatalogItems(releases);
  // "Most liked this week" (Karl, 8 Dec 2026): the week's most-♪'d albums and
  // singles. Refreshed with the page (revalidate = 60); empty until there are
  // likes, and then the row simply doesn't render.
  const topLiked = pickRanked(items, await getTopLikedKeys(7, 24), 8);

  return (
    <div className="max-w-6xl mx-auto px-6 py-12">
      <h1 className="text-3xl font-bold">Music Catalog</h1>
      <p className="mt-2 mb-8 text-text-secondary">
        Browse every release on MELORI Music.
      </p>
      <MusicPageClient items={items} topLiked={topLiked} />
    </div>
  );
}
