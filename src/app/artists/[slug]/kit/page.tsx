import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ShareButton from "@/components/ShareButton";
import { getArtistBySlug } from "@/lib/data";
import { artistQrImageUrl, artistShortLink } from "@/lib/creatorKit";

// Creator kit (Karl, 8 Dec 2026): the page every new artist's welcome email
// points to. Their QR code, a one-tap download, a share button and three ways
// to use it. Kept out of search: it is a tool for the artist, not a page for
// listeners (the artist page itself is the one Google should find).
export const revalidate = 300;

export const metadata: Metadata = {
  title: "Creator kit",
  robots: { index: false, follow: false },
};

export default async function CreatorKitPage(props: { params: Promise<{ slug: string }> }) {
  const { slug } = await props.params;
  const data = await getArtistBySlug(slug).catch(() => null);
  if (!data) notFound();
  const { artist } = data;
  const link = artistShortLink(artist.id);
  const qr = artistQrImageUrl(artist.id);

  return (
    <div className="mx-auto max-w-xl px-4 py-10 sm:px-6">
      <p className="text-xs font-semibold uppercase tracking-widest text-brand-primary">Creator kit</p>
      <h1 className="mt-1 text-3xl font-bold">{artist.name}</h1>
      <p className="mt-2 text-text-secondary">
        Anyone who scans this code lands on your page and your music.
      </p>

      <div className="mt-6 rounded-2xl bg-white p-4 shadow-lg" data-testid="creator-qr">
        {/* eslint-disable-next-line @next/next/no-img-element -- generated PNG, not an optimizable photo */}
        <img src={qr} alt={`QR code for ${artist.name} on Melori`} width={1024} height={1024} className="h-auto w-full" />
        <p className="mt-2 text-center text-sm font-semibold text-black">Scan to hear {artist.name} on Melori</p>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <a
          href={`${qr}?download=1`}
          className="rounded-full bg-brand-primary px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90"
          data-testid="creator-qr-download"
        >
          Download QR code
        </a>
        <ShareButton url={link} title={`${artist.name} on Melori`} text={`Hear ${artist.name} on Melori`} label="Share your page" />
        <Link href={`/artists/${encodeURIComponent(slug)}`} className="text-sm font-semibold text-text-secondary hover:text-brand-primary">
          View your page &rarr;
        </Link>
      </div>

      <p className="mt-3 break-all text-sm text-text-secondary">
        Your link: <span className="font-medium text-text-primary">{link}</span>
      </p>

      <h2 className="mt-8 text-lg font-bold">Three ways to use it</h2>
      <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-text-secondary">
        <li>Put it on your phone&apos;s lock screen or story so people can scan it at shows.</li>
        <li>Print it on flyers, CD sleeves, merch tags or business cards.</li>
        <li>Post it with &ldquo;Scan to hear my music on Melori&rdquo;.</li>
      </ol>
      <p className="mt-4 text-sm text-text-secondary">
        This code never changes, even if you rename your page, so print it with confidence.
      </p>
    </div>
  );
}
