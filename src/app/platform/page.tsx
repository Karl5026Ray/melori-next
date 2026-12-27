// The homepage for a signed-out visitor (Karl's build list, 2 Dec 2026).
//
// Served at melorimusic.org/ (signed out) and melori.org/ via the rewrites in
// src/proxy.ts. A signed-in member never sees it: the proxy sends them to the
// app, and <DoorSessionForward> catches the iOS case the proxy cannot see.
//
// WHAT CHANGED
// The door used to be a sign-up form with four small cards under it. Visitors
// read it as "a music sign-up page" and never found the books, radio, cinema,
// photography or live rooms. Now the page shows what's inside first and asks
// for the account last:
//   hero + free radio show → six doors → this week → start here (Pip) →
//   Karl also wrote the book → creators → sign-up form.
//
// RULES THIS PAGE KEEPS
// • Cached, not dynamic: `revalidate`, never force-dynamic, and no sign-in
//   check in the server render. force-dynamic stamps no-store, which the iOS
//   app treats as "page couldn't load" (issue #280, tasks/lessons.md).
// • No typed-in counts. Books come from src/lib/books.ts, tracks from the
//   catalog (src/lib/homeDoor.server.ts).
// • Free listening is the Melori Radio show only. Songs need an account, so
//   nothing here promises song previews (Karl, 2 Dec).
// • Books are Melori's only revenue: every taste leads to a cover you can tap.
// • Absolute APP_ORIGIN links: the door is also served on melori.org, and
//   those pages live on melorimusic.org. Nothing links into the native app's
//   world (melori.org is not in capacitor allowNavigation).

import type { Metadata } from "next";
import { ArrowRight, BookOpen, Camera, Clapperboard, Music2, RadioTower, Mic2 } from "lucide-react";
import ShowPlayer from "@/components/shows/ShowPlayer";
import DoorSignup from "@/components/door/DoorSignup";
import Link from "next/link";
import { FeaturedSingleCard } from "@/components/door/FeaturedSingleCard";
import { DoorHeroPhoto, DoorReason, DoorSessionMode } from "@/components/door/DoorClientBits";
import { getHomeData } from "@/lib/homeDoor.server";
import { imgAt, imgProps, imgToday } from "@/lib/img";
import SignupTheme from "@/components/signupTheme/SignupTheme";
import AlbumPicker from "@/components/door/AlbumPicker";
import { CinemaDoorArt, LiveDoorArt } from "@/components/door/DoorArt";
import LazyVideo from "@/components/door/LazyVideo";
import { ACCESS_LINE, HERO_LINE, HERO_TITLE, SIGN_IN_PATH, SIGNUP_CTA } from "@/lib/signupCopy";
import {
  formatCount,
  homeBook,
  DOOR_PHOTOS,
  FEATURED_SAMPLES,
  HOME_PLACEHOLDERS,
  liveBookCount,
  START_HERE,
  type HomeBook,
} from "@/lib/homeDoor";
import { BOOK_SERIES, bookPagePath, coverUrlFor } from "@/lib/books";
import { BookClip } from "@/components/books/BookClip";
import { SampleCardLink } from "@/components/books/BookSample";
import { PORTFOLIO_URL, KARL_PROFILE_PATH } from "@/lib/karlray";

// ISR: rebuilt at most every 5 minutes, served from cache in between.
export const revalidate = 300;

const APP_ORIGIN = "https://melorimusic.org";
const app = (path: string) => `${APP_ORIGIN}${path}`;

const TITLE = "Melori — music, radio, books, live rooms and cinema";
const DESCRIPTION =
  "Independent creators share their work and go live: free radio shows, books, live audio rooms, cinema nights and photography. Free to join.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/",
    siteName: "Melori",
    type: "website",
    images: [{ url: "/images/og-card.png", alt: "Melori" }],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: ["/images/og-card.png"],
  },
};

// The hero lives in Supabase Storage (images/site/) so Karl can swap it from
// the dashboard without a deploy.
const SITE_ASSET_BASE = `${(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "")}/storage/v1/object/public/images/site`;
const HAS_SUPABASE = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL);
const HERO = HAS_SUPABASE ? `${SITE_ASSET_BASE}/melori-header.jpg` : "";
const HERO_MOBILE = HAS_SUPABASE ? `${SITE_ASSET_BASE}/melori-header-mobile.jpg` : "";

/** The people in the hero photo, left to right. Update when the photo changes. */
const HERO_CAST: { name: string; href?: string; note?: string }[] = [
  { name: "SHADAI", href: "/artists/shadai" },
  { name: "Gloria Joy Rivers", href: "/artists/gloria-joy-rivers" },
  { name: "Kaiel R", href: "/artists/kaiel-r" },
  { name: "Jade", note: "Melori Radio" },
  { name: "Missy", href: "/books/woe", note: "WOE" },
];

const SECTION_LABEL = "text-xs font-semibold uppercase tracking-[0.2em] text-melori-teal";
const H2 = "mt-2 text-2xl font-bold leading-tight sm:text-3xl";
const CARD =
  "group block overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] transition hover:border-[#c9a96e]/60 hover:bg-white/[0.05]";

function Img({
  src,
  alt,
  className,
  sizes = "(max-width: 640px) 92vw, 380px",
}: {
  src: string;
  alt: string;
  className?: string;
  /** How wide it is drawn; picks a right-sized file (src/lib/img.ts). */
  sizes?: string;
}) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img {...imgProps(src, sizes)} alt={alt} loading="lazy" decoding="async" className={className} />;
}

/** "WOE: Second Edition" + "Expanded · 18+" -> "Second Edition · 18+". */
function coverLabel(title: string, badge?: string): string {
  const short = title.replace(/^WOE:\s*/, "");
  const tag = badge?.split("·").pop()?.trim();
  return tag ? `${short} · ${tag}` : short;
}

function BookCover({ book, className }: { book: HomeBook; className?: string }) {
  return (
    <a href={book.href} target="_blank" rel="noopener noreferrer" className={`block ${className ?? ""}`}>
      <Img
        src={book.cover}
        alt={`${book.title} — book cover`}
        sizes="(max-width: 640px) 30vw, 140px"
        className="aspect-[2/3] w-full rounded-lg object-cover shadow-lg shadow-black/40 transition group-hover:scale-[1.02]"
      />
    </a>
  );
}

export default async function MeloriHomePage() {
  const { latestShow, trackCount, creators, doorAlbums, featuredSingle, karlPhoto } =
    await getHomeData();
  const bookCount = liveBookCount();

  const books = {
    pip: homeBook("melori-band", "Pip Speaks Up"),
    wtb: homeBook("without-the-blacks", "The Beginning"),
    wijb: homeBook("was-it-just-business", "Was It Just Business?"),
    table: homeBook("say-it-out-loud", "The Table"),
    woe: homeBook("woe", "WOE"),
    wtbComplete: homeBook("without-the-blacks", "The Complete Edition"),
    woe2: homeBook("woe", "WOE: Second Edition"),
    yarn: homeBook("yarn", "YARN"),
  };
  const doorCovers = [books.pip, books.wtb, books.wijb, books.table].filter(
    (b): b is HomeBook => b !== null,
  );
  // WOE: Second Edition and YARN added (Karl, 6 Dec 2026).
  const authorBooks = [books.woe, books.woe2, books.yarn, books.wtbComplete, books.wijb].filter(
    (b): b is HomeBook => b !== null,
  );

  const wijbBook =
    BOOK_SERIES.find((x) => x.id === "was-it-just-business")?.books.find((b) => b.title === "Was It Just Business?") ?? null;
  const woeSeries = BOOK_SERIES.find((x) => x.id === "woe");
  const woeBook = woeSeries?.books.find((b) => b.title === "WOE") ?? null;
  const woeCovers = (woeSeries?.books ?? []).flatMap((b) => {
    const cover = coverUrlFor(b);
    if (!woeSeries || !cover) return [];
    return [{ title: b.title, cover, href: bookPagePath(woeSeries, b), label: coverLabel(b.title, b.badge) }];
  });

  const startSeries = BOOK_SERIES.find((x) => x.id === START_HERE.seriesId);
  const startBook = startSeries?.books.find((b) => b.title === START_HERE.title);
  const startCovers = (startSeries?.books ?? []).flatMap((b) => {
    const cover = coverUrlFor(b);
    return startSeries && cover && b.live !== false
      ? [{ title: b.title, badge: b.badge, cover, href: bookPagePath(startSeries, b) }]
      : [];
  });

  const doors: {
    key: string;
    href: string;
    icon: typeof Music2;
    name: string;
    brand: string;
    line: string;
    image?: string;
  }[] = [
    {
      key: "music",
      // /music is the collection for members; the proxy sends a signed-out
      // visitor on to the public /listen page.
      href: app("/music"),
      icon: Music2,
      name: "Music",
      brand: trackCount ? `${formatCount(trackCount)} tracks` : "The catalog",
      line: "Press play free on the Melori Radio show and the new single below. A free account unlocks every full song.",
    },
    {
      key: "books",
      href: app("/books"),
      icon: BookOpen,
      name: "Books",
      brand: `${formatCount(bookCount)} books`,
      line: "Picture books, teen stories and history: The Melori Band, Without The Blacks, Was It Just Business? and more.",
    },
    {
      key: "radio",
      // Radio, not the Radio Show (Karl, 5 Dec 2026): the free show already
      // plays at the top of this page. The proxy sends a visitor without an
      // account on to the public Radio page (/radio), a member to the station.
      href: app("/social/radio"),
      icon: RadioTower,
      name: "Radio",
      brand: "Melori Radio",
      line: "Non-stop Melori Radio with Karl Ray & Jade. Free with an account.",
      // Karl and Jade, the hosts, on the door (Karl, 2 Dec 2026).
      image: DOOR_PHOTOS.radio,
    },
    {
      key: "cinema",
      href: app("/cinema"),
      icon: Clapperboard,
      name: "Cinema",
      brand: "MM Cinema",
      line: "Premieres and screenings with a live room around them.",
    },
    {
      key: "photography",
      href: app(PORTFOLIO_URL),
      icon: Camera,
      name: "Photography",
      brand: "See Karl's work",
      line: "Portraits, events and behind-the-scenes shots from Chicago.",
      image: DOOR_PHOTOS.portrait,
    },
    {
      key: "live",
      href: app("/spaces"),
      icon: Mic2,
      name: "Live Rooms",
      brand: "MM Spaces",
      line: "Live audio rooms. Drop in and listen, or ask for the mic.",
    },
  ];

  const hero = imgToday(HERO, 1200);
  const heroMobile = imgToday(HERO_MOBILE, 750);

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white" data-testid="home-door">
      <DoorSessionMode />
      {/* The hero sits in a <picture>, which browsers find late. Name the phone
          and desktop files up front so the photo starts with the page. */}
      {HERO && (
        <>
          <link rel="preload" as="image" href={heroMobile} media="(max-width: 639px)" fetchPriority="high" />
          <link rel="preload" as="image" href={hero} media="(min-width: 640px)" fetchPriority="high" />
        </>
      )}

      {/* Header: the site menu is hidden on the door, so this is the whole nav. */}
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-4 sm:gap-3 sm:px-6">
        <a href={app("/")} className="flex items-center gap-2 sm:gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imgAt("/logo/logo.png", 128)} width={36} height={36} alt="" aria-hidden="true" className="h-9 w-9" />
          <span className="text-sm font-bold tracking-[0.12em] sm:text-lg sm:tracking-[0.3em]">MELORI</span>
        </a>
        <nav className="flex items-center gap-3 whitespace-nowrap text-[13px] sm:gap-4 sm:text-sm" aria-label="Account">
          <a href={app(SIGN_IN_PATH)} className="door-guest-only py-2 font-medium text-[#ccc] hover:text-white">
            Sign in
          </a>
          <a
            href="#join"
            className="door-guest-only rounded-full bg-gradient-to-r from-[#c9a96e] to-[#a08050] px-3 py-2 sm:px-4 font-semibold text-[#0a0a0a]"
          >
            {SIGNUP_CTA}
          </a>
          {/* Members: the homepage is home, Music opens the collection. */}
          <a
            href={app("/music")}
            className="door-member-only rounded-full bg-gradient-to-r from-[#c9a96e] to-[#a08050] px-4 py-2 font-semibold text-[#0a0a0a]"
          >
            Music
          </a>
        </nav>
      </header>

      <DoorReason />

      {/* Hero: what Melori is, the creators, and a show you can play right now. */}
      <section className="mx-auto grid max-w-6xl gap-8 px-4 pb-12 pt-4 sm:px-6 md:grid-cols-2 md:gap-x-12 md:pt-10">
        <div className="md:self-end">
          {/* Karl's platform line (Karl + Tyrone brief, 18 Dec 2026): Melori stays a
              platform. One clear first step (the gold button), the rooms named
              right under the promise, and the same access line used everywhere
              (src/lib/signupCopy.ts). */}
          <h1 className="text-4xl font-bold leading-[1.08] sm:text-5xl">{HERO_TITLE}</h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-[#bbb] sm:text-lg">{HERO_LINE}</p>
          <p className="mt-3 text-xs uppercase tracking-widest text-[#c9a96e]" data-testid="door-rooms">
            Music · Radio · Live Rooms · Cinema · Books · Photography
          </p>
          <p className="mt-3 max-w-xl text-sm text-[#ddd]" data-testid="door-access">{ACCESS_LINE}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a
              href="#join"
              className="door-guest-only rounded-full bg-gradient-to-r from-[#c9a96e] to-[#a08050] px-6 py-3 text-sm font-semibold text-[#0a0a0a]"
            >
              {SIGNUP_CTA}
            </a>
            <a
              href={app("/music")}
              className="door-member-only rounded-full bg-gradient-to-r from-[#c9a96e] to-[#a08050] px-6 py-3 text-sm font-semibold text-[#0a0a0a]"
            >
              Go to Music
            </a>
            <a
              href="#inside"
              className="rounded-full border border-white/20 px-6 py-3 text-sm font-medium text-white hover:border-white/40"
            >
              Look around first
            </a>
            {/* Beside the buttons, not floating: it used to sit on top of the
                radio card's play button on phones. */}
            <SignupTheme placement="inline" className="door-guest-only" />
          </div>
        </div>

          {latestShow && (
            <div className="order-last md:order-none md:col-start-1 md:row-start-2 md:self-start" data-testid="door-listen">
              <p className={SECTION_LABEL}>Press play on Melori Radio, no account needed</p>
              <div className="mt-3">
                <ShowPlayer show={latestShow} compact />
              </div>
              <p className="mt-2 text-xs text-[#888]">
                <span className="door-guest-only">Hear something you like? A free account unlocks every full song.</span>{" "}
                <a href={app("/shows")} className="text-[#c9a96e] underline underline-offset-2">
                  All shows
                </a>
              </p>
            </div>
          )}

        <DoorHeroPhoto className="md:col-start-2 md:row-span-2 md:row-start-1 md:self-center" src={hero} mobileSrc={heroMobile}>
          <figcaption className="mt-2 text-center text-xs text-white/60" data-testid="door-header-cast">
            In the photo:{" "}
            {HERO_CAST.map((c, i) => (
              <span key={c.name}>
                {i > 0 && " · "}
                {c.href ? (
                  <a href={app(c.href)} className="text-[#c9a96e] underline underline-offset-2">
                    {c.name}
                  </a>
                ) : (
                  <span className="text-white/80">{c.name}</span>
                )}
                {c.note && <span className="text-white/50"> ({c.note})</span>}
              </span>
            ))}
          </figcaption>
        </DoorHeroPhoto>
      </section>

      {/* Six doors, each to a page a stranger can open. */}
      <section id="inside" className="mx-auto max-w-6xl scroll-mt-4 px-4 pb-14 sm:px-6" data-testid="door-cards">
        <p className={SECTION_LABEL}>Inside Melori</p>
        <h2 className={H2}>Six rooms. Take a look, no account needed.</h2>
        <ul className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {doors.map((d) => {
            const Icon = d.icon;
            return (
              <li key={d.key} data-door={d.key}>
                <a href={d.href} className={CARD}>
                  <div className="relative aspect-[16/10] overflow-hidden bg-[radial-gradient(ellipse_at_50%_30%,#2a2113_0%,#141210_55%,#0a0a0a_100%)]">
                    {d.key === "books" && doorCovers.length > 0 ? (
                      <div className="absolute inset-0 grid grid-cols-4 items-center gap-2 px-4">
                        {doorCovers.map((b) => (
                          <Img
                            key={b.title}
                            src={b.cover}
                            alt={`${b.title} — book cover`}
                            sizes="90px"
                            className="aspect-[2/3] w-full rounded-md object-cover shadow-lg shadow-black/50"
                          />
                        ))}
                      </div>
                    ) : d.key === "music" && doorAlbums.length > 0 ? (
                      <AlbumPicker albums={doorAlbums} />
                    ) : d.key === "cinema" ? (
                      <CinemaDoorArt />
                    ) : d.key === "live" ? (
                      <LiveDoorArt />
                    ) : d.image ? (
                      <Img
                        src={d.image}
                        alt=""
                        className={`h-full w-full object-cover transition duration-300 group-hover:scale-[1.03] ${
                          // Karl sits left of centre in his photo.
                          d.key === "photography" ? "object-[25%_50%]" : ""
                        }`}
                      />
                    ) : (
                      <div className="grid h-full place-items-center text-[#c9a96e]/60">
                        <Icon className="h-12 w-12" aria-hidden />
                      </div>
                    )}
                  </div>
                  <div className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-lg font-semibold">
                        <Icon className="h-4 w-4 text-melori-teal" aria-hidden />
                        {d.name}
                      </span>
                      <ArrowRight
                        className="h-4 w-4 text-[#666] transition group-hover:translate-x-0.5 group-hover:text-[#c9a96e]"
                        aria-hidden
                      />
                    </div>
                    <p className="mt-0.5 text-xs font-semibold text-[#c9a96e]">{d.brand}</p>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#aaa]">{d.line}</p>
                  </div>
                </a>
                {/* Gallery first, booking second (Karl, 2 Dec). Outside the
                    card's link so the two never nest. */}
                {d.key === "photography" && (
                  <a
                    href="tel:+12194404694"
                    className="mt-2 inline-block px-1 text-xs font-medium text-[#999] hover:text-[#c9a96e]"
                  >
                    Book a session: (219) 440-4694
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {/* This week. */}
      <section className="mx-auto max-w-6xl px-4 pb-14 sm:px-6" data-testid="door-this-week">
        <p className={SECTION_LABEL}>This week</p>
        <h2 className={H2}>New on Melori</h2>
        <div className="-mx-4 mt-6 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0">
          {/* Tap to play: this week's single plays for everyone, no account
              needed (Karl, 2 Dec 2026). */}
          {featuredSingle && (() => {
            const sample = FEATURED_SAMPLES[featuredSingle.slug];
            const cardClass = `${CARD} w-64 shrink-0 snap-start sm:w-auto`;
            const body = (
              <>
                <Img
                  src={featuredSingle.coverUrl}
                  sizes="(max-width: 640px) 256px, 380px"
                  alt={`${featuredSingle.title} by ${featuredSingle.artist} — single cover`}
                  className="aspect-square w-full object-cover"
                />
                <span className="block p-4">
                  <span className="block text-xs font-semibold text-[#c9a96e]">New single</span>
                  <span className="mt-1 block font-semibold">{featuredSingle.title}</span>
                  <span className="block text-sm text-[#aaa]">{featuredSingle.artist}</span>
                  <span className="mt-2 block text-xs text-[#c9a96e]">
                    {sample ? "▶ Tap to hear it, no account needed" : "Hear the full song with a free account"}
                  </span>
                </span>
              </>
            );
            return sample ? (
              <FeaturedSingleCard
                title={featuredSingle.title}
                artist={featuredSingle.artist}
                coverUrl={featuredSingle.coverUrl}
                src={sample}
                className={cardClass}
              >
                {body}
              </FeaturedSingleCard>
            ) : (
              <a href={app(`/albums/${featuredSingle.slug}`)} className={cardClass} data-testid="door-featured-single">
                {body}
              </a>
            );
          })()}
          {/* WOE card links to the book. Its Chapter 27 audio was removed
              (Karl, 6 Dec 2026): that recording was from the 18+ edition. */}
          {woeBook ? (
          <div className={`${CARD} w-64 shrink-0 snap-start sm:w-auto`} data-testid="woe-card">
          <Link href="/books/woe/woe" prefetch={false} className="block">
            {woeBook.clip ? (
              // Silent looping preview; the full clip with sound is on the
              // book page (Karl, 6 Dec 2026).
              <LazyVideo
                data-testid="woe-clip-preview"
                src={woeBook.clip.src}
                poster={woeBook.clip.poster}
                aria-label={woeBook.clip.label}
                className="aspect-square w-full object-cover"
              />
            ) : (
              <Img
                src={HOME_PLACEHOLDERS.woeFilm}
                alt="WOE — still from the film"
                className="aspect-square w-full object-cover"
              />
            )}
            <div className="p-4">
              <p className="text-xs font-semibold text-[#c9a96e]">
                {woeBook.clip ? "▶ Watch a scene / Book" : "The film / Book"}
              </p>
              <p className="mt-1 font-semibold">WOE</p>
              <p className="text-sm text-[#aaa]">A Chicago novel by Karl Ray</p>
            </div>
          </Link>
          {/* Both WOE covers under the clip, in the same card (Karl, 6 Dec 2026). */}
          {woeCovers.length > 0 && (
            <div className="grid grid-cols-2 gap-3 px-4 pb-4" data-testid="woe-card-covers">
              {woeCovers.map((c) => (
                <Link key={c.href} href={c.href} prefetch={false} className="block text-center">
                  <Img
                    src={c.cover}
                    alt={`${c.title} — book cover`}
                    className="mx-auto aspect-[2/3] w-full rounded-md object-cover shadow-lg shadow-black/50 transition hover:scale-[1.03]"
                  />
                  <span className="mt-1.5 block text-[11px] font-semibold leading-tight">{c.label}</span>
                </Link>
              ))}
            </div>
          )}
          </div>
          ) : null}
          {/* Tap plays Chapter 1 and opens the book page (Karl, 6 Dec 2026). */}
          {books.wijb && wijbBook?.listen ? (
            <SampleCardLink
              book={wijbBook}
              href="/books/was-it-just-business/was-it-just-business"
              className={`${CARD} w-64 shrink-0 snap-start sm:w-auto`}
            >
              <div className="grid aspect-square w-full place-items-center bg-[radial-gradient(ellipse_at_50%_30%,#2a2113_0%,#141210_60%,#0a0a0a_100%)] p-6">
                <Img
                  src={books.wijb.cover}
                  alt="Was It Just Business? — book cover"
                  className="h-full w-auto rounded-md object-contain shadow-xl shadow-black/60"
                />
              </div>
              <div className="p-4">
                <p className="text-xs font-semibold text-[#c9a96e]">
                  {wijbBook?.listen ? "▶ Hear Chapter 1 / Book" : "Book"}
                </p>
                <p className="mt-1 font-semibold">Was It Just Business?</p>
                <p className="text-sm text-[#aaa]">Slavery, its legacy, and finding common ground</p>
              </div>
            </SampleCardLink>
          ) : books.wijb ? (
            <a
              href={books.wijb.href}
              target="_blank"
              rel="noopener noreferrer"
              className={`${CARD} w-64 shrink-0 snap-start sm:w-auto`}
            >
              <div className="grid aspect-square w-full place-items-center bg-[radial-gradient(ellipse_at_50%_30%,#2a2113_0%,#141210_60%,#0a0a0a_100%)] p-6">
                <Img
                  src={books.wijb.cover}
                  alt="Was It Just Business? — book cover"
                  className="h-full w-auto rounded-md object-contain shadow-xl shadow-black/60"
                />
              </div>
              <div className="p-4">
                <p className="text-xs font-semibold text-[#c9a96e]">
                  {wijbBook?.listen ? "▶ Hear Chapter 1 / Book" : "Book"}
                </p>
                <p className="mt-1 font-semibold">Was It Just Business?</p>
                <p className="text-sm text-[#aaa]">Slavery, its legacy, and finding common ground</p>
              </div>
            </a>
          ) : null}
        </div>
      </section>

      {/* Start here: the easiest taste, and the series it belongs to. */}
      {startSeries && startBook && (
        <section className="mx-auto max-w-6xl px-4 pb-14 sm:px-6" data-testid="door-start-here">
          <p className={SECTION_LABEL}>Start here</p>
          <h2 className={H2}>Watch Plus One, the animated story</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#bbb]">
            {startBook.blurb} Written by Karl Ray.
          </p>
          <div className="mt-6 rounded-3xl border border-white/10 bg-white/[0.03] p-3 sm:p-6">
            <BookClip book={START_HERE} preload="none" className="" />
            <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold text-[#c9a96e]">
                  {startCovers.length} books · {startSeries.audience}
                </p>
                <h3 className="mt-1 text-xl font-bold sm:text-2xl">{startSeries.name}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#aaa]">{startSeries.description}</p>
              </div>
              <Link
                href={`/books/${startSeries.id}`}
                prefetch={false}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#c9a96e] to-[#a08050] px-5 py-3 text-sm font-semibold text-[#0a0a0a]"
              >
                See the series
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
            <ul className="-mx-3 mt-5 flex snap-x gap-3 overflow-x-auto px-3 pb-2 sm:mx-0 sm:grid sm:grid-cols-5 sm:gap-4 sm:overflow-visible sm:px-0 lg:grid-cols-10 lg:gap-3">
              {startCovers.map((b) => (
                <li key={b.title} className="group w-24 shrink-0 snap-start sm:w-auto">
                  <Link href={b.href} prefetch={false} className="block">
                    <Img
                      src={b.cover}
                      alt={`${b.title} — book cover`}
                      sizes="(max-width: 640px) 96px, 170px"
                      className="aspect-[2/3] w-full rounded-lg object-cover shadow-lg shadow-black/40 transition group-hover:scale-[1.02]"
                    />
                    <span className="mt-1.5 block text-[11px] text-[#888]">{b.badge}</span>
                    <span className="block truncate text-xs font-semibold">{b.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
      {/* Karl also wrote the book. */}
      {authorBooks.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pb-14 sm:px-6" data-testid="door-author">
          <div className="grid items-center gap-6 rounded-3xl border border-white/10 bg-[linear-gradient(135deg,#1a150d_0%,#0d0d0d_70%)] p-5 sm:grid-cols-[auto_1fr] sm:p-8">
            {karlPhoto && (
              <a href={app(KARL_PROFILE_PATH)} className="mx-auto block sm:mx-0">
                <Img
                  src={karlPhoto}
                  alt="Karl Ray"
                  sizes="144px"
                  className="h-28 w-28 rounded-full border-2 border-[#c9a96e]/60 object-cover sm:h-36 sm:w-36"
                />
              </a>
            )}
            <div>
              <p className={SECTION_LABEL}>Founder</p>
              <h2 className={H2}>Karl also wrote the book</h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#bbb]">
                Karl Ray started Melori. He&apos;s a musician, photographer and author: the
                Chicago novels WOE and YARN, the history series Without The Blacks, and
                Was It Just Business?
              </p>
              <div className="mt-5 grid max-w-2xl grid-cols-3 gap-3 sm:grid-cols-5">
                {authorBooks.map((b) => (
                  <div key={b.title} className="group">
                    <BookCover book={b} />
                  </div>
                ))}
              </div>
              <a href={app("/books")} className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[#c9a96e] hover:underline">
                All {formatCount(bookCount)} books <ArrowRight className="h-4 w-4" aria-hidden />
              </a>
            </div>
          </div>
        </section>
      )}

      {/* Creators. */}
      {creators.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pb-14 sm:px-6" data-testid="door-creators">
          <p className={SECTION_LABEL}>On Melori</p>
          <h2 className={H2}>Meet the creators</h2>
          <ul className="-mx-4 mt-6 flex gap-5 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:px-0">
            {creators.map((c) => (
              <li key={c.slug} className="w-20 shrink-0 sm:w-24">
                <a href={app(`/artists/${c.slug}`)} className="group block text-center">
                  <Img
                    src={c.avatarUrl}
                    alt=""
                    sizes="96px"
                    className="mx-auto aspect-square w-full rounded-full border-2 border-white/10 object-cover transition group-hover:border-[#c9a96e]"
                  />
                  <span className="mt-2 block truncate text-xs font-medium text-[#ddd]">{c.name}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Sign-up, last: people see what they're joining before they're asked. */}
      <section id="join" className="door-guest-only scroll-mt-4 border-t border-white/10 px-4 pb-16 pt-12 sm:px-6">
        <DoorSignup />
      </section>

      <footer className="border-t border-white/10 px-4 py-6 text-center text-xs text-[#999]">
        <a href={app("/mission")} className="inline-block py-2 hover:text-white">Mission</a>
        {" · "}
        <a href={app("/terms")} className="inline-block py-2 hover:text-white">Terms</a>
        {" · "}
        <a href={app("/privacy")} className="inline-block py-2 hover:text-white">Privacy</a>
        {" · "}
        <a href={app("/support")} className="inline-block py-2 hover:text-white">Support</a>
      </footer>
    </div>
  );
}
