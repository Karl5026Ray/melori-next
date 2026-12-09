export type TalentMember = {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  creative_roles: string[] | null;
};

export type TalentDrop = {
  id: string;
  kind: "song" | "event" | "video";
  title: string;
  body: string | null;
  link_url: string | null;
  youtube_id: string | null;
  flyer_url: string | null;
  event_date: string | null;
  event_time: string | null;
  venue: string | null;
  city: string | null;
  created_at: string;
  author: TalentMember | null;
};

export const DROP_META = {
  song: { label: "New song", tag: "NEW SONG", color: "#FF7A1A" },
  event: { label: "Event flyer", tag: "EVENT", color: "#1FC8B6" },
  video: { label: "New video", tag: "NEW VIDEO", color: "#C9A84C" },
} as const;

/** "Sat, Dec 20" from YYYY-MM-DD without shifting the day across time zones. */
export function eventDateLabel(d: string | null): string {
  if (!d) return "";
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day)).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}
