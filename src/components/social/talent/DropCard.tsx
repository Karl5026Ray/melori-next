import { rolesOf } from "@/lib/creativeRoles";
import { MemberAvatar } from "./MemberAvatar";
import { DROP_META, eventDateLabel, type TalentDrop } from "./types";

function timeAgo(iso: string): string {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  return `${Math.round(s / 86400)}d`;
}

export function DropCard({
  drop,
  mine,
  onDelete,
}: {
  drop: TalentDrop;
  mine?: boolean;
  onDelete?: (id: string) => void;
}) {
  const meta = DROP_META[drop.kind];
  const role = rolesOf(drop.author?.creative_roles)[0];
  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-melori-border bg-melori-surface p-4">
      <header className="flex items-center gap-3">
        <MemberAvatar member={drop.author} px={40} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{drop.author?.display_name || "Member"}</p>
          <p className="text-xs text-melori-muted">
            {role ? `${role.label} · ` : ""}
            {timeAgo(drop.created_at)}
          </p>
        </div>
        <span className="text-[11px] font-bold tracking-widest" style={{ color: meta.color }}>
          {meta.tag}
        </span>
      </header>

      {drop.kind === "event" && drop.flyer_url && (
        <div className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={drop.flyer_url} alt={`Flyer for ${drop.title}`} className="w-full rounded-xl object-contain bg-black" />
        </div>
      )}
      {drop.kind === "video" && drop.youtube_id && (
        <div className="aspect-video w-full overflow-hidden rounded-xl bg-black">
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${drop.youtube_id}?enablejsapi=1&playsinline=1`}
            data-rotate-fill=""
            title={drop.title}
            className="h-full w-full"
            loading="lazy"
            allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      )}

      <div>
        <h3 className="text-lg font-bold leading-snug">{drop.title}</h3>
        {drop.kind === "event" && (
          <p className="mt-1 text-sm" style={{ color: meta.color }}>
            {[eventDateLabel(drop.event_date), drop.event_time, drop.venue, drop.city].filter(Boolean).join(" · ")}
          </p>
        )}
        {drop.body && <p className="mt-1 whitespace-pre-line text-sm text-melori-muted">{drop.body}</p>}
      </div>

      <div className="flex items-center justify-between gap-2">
        {drop.kind === "song" && drop.link_url ? (
          <a
            href={drop.link_url}
            className="inline-flex h-11 items-center rounded-full px-5 text-sm font-semibold text-black"
            style={{ background: meta.color }}
          >
            Listen on Melori
          </a>
        ) : (
          <span />
        )}
        {mine && onDelete && (
          <button
            type="button"
            onClick={() => onDelete(drop.id)}
            className="h-11 rounded-full px-4 text-sm text-melori-muted hover:text-melori-text"
          >
            Remove
          </button>
        )}
      </div>
    </article>
  );
}
