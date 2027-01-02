import type { Metadata } from "next";
import ShareButton from "@/components/ShareButton";
import EpisodeCard from "@/components/grace/EpisodeCard";
import {
  GRACE_CHANNEL_URL,
  GRACE_GOAL,
  GRACE_PATH,
  GRACE_PLANNER_PATH,
  type GraceEpisode,
} from "@/lib/grace";
import { SITE_URL } from "@/lib/site";
import { getSupabaseCatalogReader } from "@/lib/supabase/admin";

// Grace's page (Karl, 1 Jan 2027): her story, one episode added per day, and
// her meal planner. Public, and the same for every visitor, so it is cached
// like /video (see the note there about iOS wrappers and `no-store`).
export const revalidate = 300;

const description =
  "Grace sells one dish a day to open her own restaurant. Watch a new dish every day and plan a week of dinners on your budget, free.";

export const metadata: Metadata = {
  title: "Taste & Grace",
  description,
  alternates: { canonical: `${SITE_URL}${GRACE_PATH}` },
  openGraph: { title: "Taste & Grace", description, images: ["/images/og-card.png"] },
};

async function getEpisodes(): Promise<GraceEpisode[]> {
  // Filtered here rather than in the query: a timestamp in the query would
  // give every render its own cache key.
  const { data, error } = await getSupabaseCatalogReader()
    .from("grace_episodes")
    .select("dish, youtube_id, price, title, goes_live_at")
    .order("goes_live_at", { ascending: false });
  if (error) {
    console.error("grace getEpisodes error", error);
    return [];
  }
  const now = Date.now();
  return (data as (GraceEpisode & { goes_live_at: string })[])
    .filter((e) => new Date(e.goes_live_at).getTime() <= now)
    .map(({ dish, youtube_id, price, title }) => ({ dish, youtube_id, price, title }));
}

export default async function GracePage() {
  const episodes = await getEpisodes();
  const [today, ...earlier] = episodes;
  const earned = episodes.reduce((sum, e) => sum + e.price, 0);

  return (
    <div className="bg-brand-background text-text-primary">
      <section className="bg-[#E0115F] text-white">
        <div className="mx-auto flex max-w-5xl items-center gap-5 px-4 py-8 sm:gap-8 sm:px-6 sm:py-12">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/channels/tg.jpg"
            alt="Grace in her kitchen"
            width={200}
            height={200}
            className="h-28 w-28 flex-none rounded-full border-4 border-[#E8B04A] object-cover sm:h-44 sm:w-44"
          />
          <div className="min-w-0">
            <h1 className="font-serif text-4xl font-black leading-none sm:text-6xl">Taste &amp; Grace</h1>
            <p className="mt-3 max-w-md text-base leading-snug sm:text-lg">
              Grace sells one dish a day to open her own restaurant. Come back tomorrow for the next one.
            </p>
            {/* On a phone the video fills the first screen, so the planner needs a
                way in up here too. */}
            <a
              href={GRACE_PLANNER_PATH}
              className="mt-4 inline-flex min-h-[44px] items-center rounded-xl bg-[#FFF6E9] px-4 font-bold text-[#1B1B1B] hover:bg-white md:hidden"
            >
              Free meal planner
            </a>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="grid gap-8 md:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
          <section aria-labelledby="today">
            <h2 id="today" className="mb-3 text-2xl font-bold">
              Newest dish
            </h2>
            {today ? (
              <EpisodeCard key={today.dish} episode={today} big />
            ) : (
              <p className="text-text-secondary">The first dish is almost ready.</p>
            )}
          </section>

          <div className="flex flex-col gap-6">
            <section className="rounded-2xl bg-[#FFF6E9] p-6 text-[#1B1B1B]" aria-labelledby="planner">
              <h2 id="planner" className="font-serif text-3xl font-black leading-tight">
                Plan your week with Grace
              </h2>
              <p className="mt-2 max-w-prose">
                Set your budget and get seven dinners and one grocery list, with many of the dishes from the show. Free,
                no account needed.
              </p>
              {/* A static page behind a rewrite, so a plain link, not <Link>. */}
              <a
                href={GRACE_PLANNER_PATH}
                className="mt-5 inline-flex min-h-[48px] items-center rounded-xl bg-[#E0115F] px-6 font-bold text-white hover:bg-[#c20d51]"
              >
                Open the meal planner
              </a>
            </section>

            {earned > 0 && (
              <section aria-labelledby="fund">
                <h2 id="fund" className="text-xl font-bold">
                  Her restaurant fund
                </h2>
                <p className="mt-1 text-text-secondary">
                  <b className="text-3xl text-[#E8B04A]">${earned.toLocaleString("en-US")}</b> of $
                  {GRACE_GOAL.toLocaleString("en-US")} after {episodes.length}{" "}
                  {episodes.length === 1 ? "dish" : "dishes"}
                </p>
                <div className="mt-3 h-3 overflow-hidden rounded-full bg-brand-surface">
                  <div
                    className="h-full rounded-full bg-[#E8B04A]"
                    style={{ width: `${Math.max(1, Math.min(100, (earned / GRACE_GOAL) * 100))}%` }}
                  />
                </div>
              </section>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <ShareButton
                url={`${SITE_URL}${GRACE_PATH}`}
                title="Taste & Grace"
                text="Grace sells one dish a day to open her own restaurant."
                label="Share Grace's page"
              />
              <a
                href={GRACE_CHANNEL_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-brand-border px-4 font-semibold hover:border-brand-primary"
              >
                Subscribe on YouTube
              </a>
            </div>
            <p className="text-sm text-text-secondary">
              Taste &amp; Grace is a story by Karl Ray. Grace is an AI character, and her restaurant fund is part of the
              story.
            </p>
          </div>
        </div>

        {earlier.length > 0 && (
          <section className="mt-12" aria-labelledby="earlier">
            <h2 id="earlier" className="mb-4 text-2xl font-bold">
              Earlier dishes
            </h2>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {earlier.map((e) => (
                <EpisodeCard key={e.dish} episode={e} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
