import type { Metadata } from "next";
import ArtistCard from "@/components/ArtistCard";
import { getArtists } from "@/lib/data";

// ISR, not force-dynamic: a dynamic page is stamped `no-store`, which iOS
// in-app browsers throw away ("This page couldn't load", issue #280). Reads go
// through getSupabaseCatalogReader, so changes show within a minute.
export const revalidate = 60;

const description =
  
  "Meet the independent artists on Melori: R&B, soul, gospel, hip-hop and more. See their pages, photos and releases, free.";

export const metadata: Metadata = {
  alternates: { canonical: "/artists" },
  title: "Artists",
  description,
  openGraph: {
    title: "Artists",
    description,
    images: ["/images/og-card.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: "Artists",
    description,
    images: ["/images/og-card.png"],
  },
};

export default async function ArtistsPage() {
  // Faces first: the page used to open on a wall of blank initials because it
  // sorted by name alone. Still alphabetical inside each group.
  const all = await getArtists().catch(() => []);
  const artists = [
    ...all.filter((a) => a.avatar_url),
    ...all.filter((a) => !a.avatar_url),
  ];

  return (
    <div className="max-w-6xl mx-auto px-6 py-12">
      <h1 className="text-3xl font-bold">Artists</h1>
      <p className="mt-2 mb-8 text-text-secondary">
        Discover the independent artists on MELORI Music.
      </p>

      {artists.length === 0 ? (
        <p className="text-text-secondary">No artists published yet.</p>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {artists.map((artist) => (
            <ArtistCard key={artist.id} artist={artist} />
          ))}
        </div>
      )}
    </div>
  );
}
