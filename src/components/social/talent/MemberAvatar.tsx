import Link from "next/link";
import { RoleBadge } from "./RoleBadge";
import type { TalentMember } from "./types";

/** A member picture with their MM Talent badge(s); links to the profile. */
export function MemberAvatar({
  member,
  px,
  ring = "#161616",
  link = true,
}: {
  member: TalentMember | null;
  px: number;
  ring?: string;
  link?: boolean;
}) {
  const pic = (
    <span className="relative inline-block shrink-0" style={{ width: px, height: px }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={member?.avatar_url || "/favicon.png"}
        alt=""
        className="h-full w-full rounded-full object-cover"
      />
      <RoleBadge roles={member?.creative_roles} avatarPx={px} ring={ring} />
    </span>
  );
  if (!link || !member?.username) return pic;
  return (
    <Link
      href={`/social/profile/${encodeURIComponent(member.username)}`}
      aria-label={`Open ${member.display_name || "this member"}'s profile`}
      className="shrink-0 rounded-full"
    >
      {pic}
    </Link>
  );
}
