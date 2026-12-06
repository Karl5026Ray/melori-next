// Free gifts for joining Karl's email list (Karl, 5 Dec 2026: "if that gift
// does not cost anything, yes, let's go!").
//
// Each gift is a PDF under public/gifts, so it costs nothing to give. Signups
// go into public.contact_signups (the list the admin email blast already
// sends to) with source "gift:<id>", so Karl can see which gift brought
// each reader in.
//
// TO ADD A GIFT: drop the PDF in public/gifts and add an entry here. The Table
// (Say It Out Loud) is next once its sample PDF is made.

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
    seriesIds: ["hikari-discovers", "melori-band"],
  },
  {
    id: "woe-chapter-one",
    title: "WOE, Chapter One",
    forWho: "For grown readers",
    description: "The first chapter of Karl Ray's Chicago novel, free to read.",
    file: "/gifts/woe-chapter-one.pdf",
    seriesIds: ["woe"],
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
