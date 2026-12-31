// Free gifts for joining Karl's email list (Karl, 5 Dec 2026: "if that gift
// does not cost anything, yes, let's go!").
//
// Each gift is a PDF under public/gifts, so it costs nothing to give. Signups
// go into public.contact_signups (the list the admin email blast already
// sends to) with source "gift:<id>", so Karl can see which gift brought
// each reader in.
//
// TO ADD A GIFT: drop the PDF in public/gifts and add an entry here. The Table
// (Say It Out Loud) is next once a sample PDF under 10 MB is made.

export type Gift = {
  id: string;
  title: string;
  /** Who it's for, one short line. */
  forWho: string;
  description: string;
  /** Path under /public. */
  file: string;
  /** Series whose book pages pick this gift first. */
  seriesIds: string[];
};

export const GIFTS: Gift[] = [
  {
    id: "hikari-coloring",
    title: "Hikari coloring pages",
    forWho: "For kids 3–8",
    description: "Four printable pages from Hikari Discovers. Print as many as you like.",
    file: "/gifts/hikari-coloring-pages.pdf",
    seriesIds: ["hikari-discovers", "melori-band", "melori-band-activity"],
  },
  {
    id: "woe-chapter-one",
    title: "WOE, Chapter One",
    forWho: "For grown readers",
    description: "The first chapter of Karl Ray's Chicago novel, free to read.",
    file: "/gifts/woe-chapter-one.pdf",
    seriesIds: ["woe"],
  },
  // First chapters added 6 Dec 2026 (Karl: "allow visitors an option to
  // choose from a drop down... a few other 1st chapters"). Built by
  // scripts/make-gift-chapters.py from the published books.
  {
    id: "wijb-chapter-one",
    title: "Was It Just Business?, Introduction & Chapter One",
    forWho: "History · adults",
    description: "Slavery, the American ledger, and the account that was never settled. Starts in Pullman.",
    file: "/gifts/was-it-just-business-chapter-one.pdf",
    seriesIds: ["was-it-just-business"],
  },
  {
    id: "wtb-chapter-one",
    title: "Without the Blacks: Introduction & Chapter One",
    forWho: "History · all ages",
    description: "Put the pages back: African history from the beginning, facts only.",
    file: "/gifts/without-the-blacks-chapter-one.pdf",
    seriesIds: ["without-the-blacks"],
  },
  {
    id: "yarn-chapter-one",
    title: "YARN, Prologue & Chapter One",
    forWho: "Fiction · grown readers",
    description: "A yawn is a doorway. A Chicago thriller and love story.",
    file: "/gifts/yarn-chapter-one.pdf",
    seriesIds: ["yarn"],
  },
  {
    id: "rbms-chapter-one",
    title: "Right Before My Song, Chapter One",
    forWho: "Stress & health · adults",
    description: "Stress 101, from the man everybody calls.",
    file: "/gifts/right-before-my-song-chapter-one.pdf",
    seriesIds: ["right-before-my-song"],
  },
  {
    id: "denny-opening",
    title: "Denny: Never Give Up, the first three chapters",
    forWho: "Memoir · all ages",
    description: "One day in the life of Denzel Maurice Henderson, as remembered by his uncle.",
    file: "/gifts/denny-opening-chapters.pdf",
    seriesIds: ["denny"],
  },
];

export function giftById(id: string): Gift | undefined {
  return GIFTS.find((g) => g.id === id);
}

/** The gift a book page should offer first. */
export function giftForSeries(seriesId: string | undefined): Gift {
  return GIFTS.find((g) => seriesId && g.seriesIds.includes(seriesId)) ?? GIFTS[0]!;
}

export const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

export type GiftSignupInput = { email: string; firstName: string; giftId: string };

/** Validates a signup body. Pure, so the test can cover it. */
export function validateGiftSignup(
  body: unknown,
): { ok: true; value: GiftSignupInput } | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const email = String(b.email ?? "").trim().toLowerCase().slice(0, 254);
  const firstName = String(b.firstName ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
  const giftId = String(b.giftId ?? "");
  if (!EMAIL_RE.test(email)) return { ok: false, error: "Please enter a valid email address." };
  if (!giftById(giftId)) return { ok: false, error: "Please pick a gift." };
  return { ok: true, value: { email, firstName, giftId } };
}
