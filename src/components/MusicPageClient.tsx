"use client";

import { useState } from "react";
import CatalogCard from "@/components/CatalogCard";
import MusicCatalog from "@/components/MusicCatalog";
import type { CatalogItem } from "@/lib/catalog";

// Owns the page's single search box and hands the query down to the one
// catalog grid.
//
// This page used to render two lists: a "Latest from Artists" strip of studio
// uploads above the release catalog. That split is gone — artist uploads are
// ordinary catalog items now, so there is one list, one search, one sort.
export default function MusicPageClient({
  items,
  topLiked = [],
}: {
  items: CatalogItem[];
  topLiked?: CatalogItem[];
}) {
  const [query, setQuery] = useState("");

  return (
    <div>
      <div className="mb-8">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by title, artist, song or genre…"
          aria-label="Search all music"
          className="w-full rounded-md border border-input-border bg-brand-surface px-4 py-2 text-text-primary placeholder:text-text-secondary focus:border-brand-primary focus:outline-none sm:max-w-md"
        />
      </div>

      {/* Most liked this week — hidden while searching, and until anything
          has been liked. */}
      {topLiked.length > 0 && !query.trim() && (
        <section className="mb-10" data-testid="most-liked-week">
          <h2 className="mb-4 flex items-center gap-2 text-xl font-bold">
            <span aria-hidden className="text-brand-primary">♪</span>
            Most liked this week
          </h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {topLiked.map((item) => (
              <CatalogCard key={`top:${item.key}`} item={item} />
            ))}
          </div>
        </section>
      )}

      <MusicCatalog items={items} externalQuery={query} />
    </div>
  );
}
