// "Welcome home" email (Karl, 27 Dec 2026): "dress up your profile with your
// info and images. You have just found your new home." Sent once, about ten
// minutes after sign-up, by /api/cron/member-welcome.
//
// Pure: no Supabase, React or Next imports, so tsx tests can load it.

import { EDIT_OWN_PROFILE_PATH, welcomeName } from "@/lib/profileSetup";

const HOST = "https://melorimusic.org";
export const MEMBER_PAGE_URL = `${HOST}${EDIT_OWN_PROFILE_PATH}`;
export const CLAIM_BADGE_URL = `${HOST}/social/talent/claim`;

export const MEMBER_WELCOME_SUBJECT = "Welcome home. Your Melori page is ready";

/** Melori is more than music (Karl, 27 Dec 2026): name the rest of it. */
export const MORE_THAN_MUSIC = [
  { label: "Melori Mirror", what: "short videos from members", url: `${HOST}/social/mirror` },
  { label: "MM Spaces", what: "live audio rooms to talk and listen", url: `${HOST}/social/spaces` },
  { label: "MM Cinema", what: "watch together and talk about it", url: `${HOST}/social/cinema` },
  { label: "MM Talent", what: "claim a badge and post what's new", url: CLAIM_BADGE_URL },
] as const;

export interface MemberWelcome {
  displayName: string | null;
  username: string | null;
  unsubscribeUrl: string;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** "Hi Taliyah," or plain "Hi," when there is no real name to use. */
export function memberGreeting(m: Pick<MemberWelcome, "displayName" | "username">): string {
  const name = welcomeName({ display_name: m.displayName, username: m.username });
  return name === "there" || name === "New User" ? "Hi," : `Hi ${name},`;
}

export function memberWelcomeText(m: MemberWelcome): string {
  return [
    memberGreeting(m),
    "",
    "You just found your new home. Melori is where independent creators share their work and find each other.",
    "",
    "You already have your own page. Now dress it up:",
    "",
    "1. Add your profile picture and bio. The link below opens them for you.",
    "2. Add your photos. Tap the Photos tab. You can have up to 20.",
    "3. Add a banner across the top.",
    "",
    `Open your page: ${MEMBER_PAGE_URL}`,
    "",
    "Melori is more than music. Take a look around:",
    ...MORE_THAN_MUSIC.map((x) => `- ${x.label}: ${x.what}. ${x.url}`),
    "",
    "Karl Ray",
    "Founder, Melori",
    "melori.org",
    "",
    `You're getting this because you joined Melori. Turn off Melori emails: ${m.unsubscribeUrl}`,
  ].join("\n");
}

export function memberWelcomeHtml(m: MemberWelcome): string {
  const p = "font-size:16px;line-height:1.6;margin:0 0 16px;";
  return `
  <div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a;">
    <h1 style="font-size:22px;margin:0 0 16px;">Welcome home.</h1>
    <p style="${p}">${escapeHtml(memberGreeting(m))}</p>
    <p style="${p}">You just found your new home. Melori is where independent creators share their work and find each other.</p>
    <p style="${p}"><strong>You already have your own page.</strong> Now dress it up:</p>
    <ol style="font-size:16px;line-height:1.6;margin:0 0 24px;padding-left:22px;">
      <li><strong>Add your profile picture and bio.</strong> The button below opens them for you.</li>
      <li><strong>Add your photos.</strong> Tap the Photos tab. You can have up to 20.</li>
      <li><strong>Add a banner</strong> across the top.</li>
    </ol>
    <p style="margin:0 0 28px;">
      <a href="${MEMBER_PAGE_URL}" style="display:inline-block;background:#7c3aed;color:#ffffff;text-decoration:none;font-weight:600;font-size:16px;padding:12px 24px;border-radius:9999px;">Add my picture and bio</a>
    </p>
    <p style="font-size:16px;line-height:1.6;margin:0 0 8px;"><strong>Melori is more than music.</strong> Take a look around:</p>
    <ul style="font-size:16px;line-height:1.6;margin:0 0 24px;padding-left:22px;">
      ${MORE_THAN_MUSIC.map((x) => `<li><a href="${x.url}" style="color:#7c3aed;">${x.label}</a>: ${x.what}</li>`).join("\n      ")}
    </ul>
    <p style="${p}">Karl Ray<br/>Founder, Melori<br/><a href="https://melori.org" style="color:#7c3aed;">melori.org</a></p>
    <p style="font-size:12px;line-height:1.6;color:#888;margin:16px 0 0;border-top:1px solid #ececec;padding-top:12px;">You're getting this because you joined Melori. <a href="${escapeHtml(m.unsubscribeUrl)}" style="color:#888;">Turn off Melori emails</a>.</p>
  </div>`;
}
