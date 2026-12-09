"use client";

// MM Talent hub (design: MM Talent canvas, 9 Dec 2026).
// Every member is already approved; a badge just shows what they do.

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { authFetch } from "@/lib/authClient";
import { useAuth } from "@/components/social/providers/AuthProvider";
import {
  CREATIVE_ROLES,
  FAMILY_COLORS,
  FAMILY_LABELS,
  rolesOf,
  type RoleFamily,
} from "@/lib/creativeRoles";
import { MemberAvatar } from "@/components/social/talent/MemberAvatar";
import ArtistCard from "@/components/ArtistCard";
import type { Artist } from "@/types";
import { RoleIcon } from "@/components/social/talent/RoleBadge";
import { DROP_META, eventDateLabel, type TalentDrop, type TalentMember } from "@/components/social/talent/types";

type Filter = "all" | RoleFamily;
const FILTERS: Filter[] = ["all", "performer", "visual", "maker"];

export default function TalentHub() {
  const { user } = useAuth();
  const [members, setMembers] = useState<TalentMember[]>([]);
  const [latest, setLatest] = useState<TalentDrop[]>([]);
  const [myRoles, setMyRoles] = useState<string[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [loading, setLoading] = useState(true);
  const [artists, setArtists] = useState<Artist[]>([]);

  // Artists on Melori, at the bottom of the page (MM Talent took the Artists
  // slot in the M menu, Karl, 9 Dec 2026). Public list, no sign-in needed.
  useEffect(() => {
    let alive = true;
    fetch("/api/artists")
      .then((r) => (r.ok ? r.json() : { artists: [] }))
      .then((j) => alive && setArtists(j.artists ?? []))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    authFetch("/api/social/talent")
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "Could not load MM Talent");
        if (!alive) return;
        setMembers(j.members ?? []);
        setLatest(j.latest ?? []);
        setMyRoles(j.me?.roles ?? []);
      })
      .catch((e) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [user]);

  // One tile per member, labelled with their first role in the active family.
  const shown = useMemo(
    () =>
      members
        .map((m) => ({ m, role: rolesOf(m.creative_roles).find((r) => filter === "all" || r.family === filter) }))
        .filter((x) => x.role),
    [members, filter],
  );

  // Roles nobody holds yet become "Open seat" invites (honest, never fake profiles).
  const openSeats = useMemo(() => {
    const held = new Set(members.flatMap((m) => m.creative_roles ?? []));
    return CREATIVE_ROLES.filter((r) => !held.has(r.id) && (filter === "all" || r.family === filter)).slice(0, 3);
  }, [members, filter]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-3xl font-bold">MM Talent</h1>
        <p className="mt-2 text-melori-muted">Sign in to meet the creatives on Melori.</p>
        <Link href="/social/auth" className="mt-6 inline-flex h-11 items-center rounded-full bg-[#FF7A1A] px-6 font-semibold text-black">
          Sign in
        </Link>
      </div>
    );
  }

  const hasBadge = myRoles.length > 0;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold tracking-[0.2em] text-[#FF7A1A]">MELORI</p>
          <h1 className="text-3xl font-bold">MM Talent</h1>
          <p className="mt-1 text-sm text-melori-muted">
            Singers, dancers, models, shooters and makers. Find each other and build something.
          </p>
        </div>
        <Link
          href="/social/talent/claim"
          className="inline-flex h-11 items-center rounded-full bg-[#FF7A1A] px-5 text-sm font-semibold text-black"
        >
          {hasBadge ? "Change my badge" : "Claim a badge"}
        </Link>
      </header>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter creatives">
        {FILTERS.map((f) => {
          const on = filter === f;
          return (
            <button
              key={f}
              type="button"
              aria-pressed={on}
              onClick={() => setFilter(f)}
              className={`inline-flex h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold ${
                on ? "border-melori-text bg-melori-text text-black" : "border-melori-border bg-melori-surface"
              }`}
            >
              {f !== "all" && <span className="h-2.5 w-2.5 rounded-full" style={{ background: FAMILY_COLORS[f] }} />}
              {f === "all" ? "All" : FAMILY_LABELS[f]}
            </button>
          );
        })}
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">Creatives</h2>
        {loading ? (
          <p className="text-sm text-melori-muted">Loading…</p>
        ) : (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
            {shown.map(({ m, role }) => (
              <div key={m.id} className="flex flex-col items-center gap-2 rounded-2xl border border-melori-border bg-melori-surface px-2 py-4 text-center">
                <MemberAvatar member={m} px={72} />
                <div className="min-w-0">
                  <p className="line-clamp-2 text-[13px] font-semibold leading-tight">{m.display_name || "Member"}</p>
                  <p className="text-xs text-melori-muted">{role!.label}</p>
                </div>
              </div>
            ))}
            {openSeats.map((r) => (
              <Link
                key={`open-${r.id}`}
                href="/social/talent/claim"
                className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-melori-border px-2 py-4 text-center"
              >
                <span className="relative flex h-[72px] w-[72px] items-center justify-center rounded-full border-2 border-dashed border-melori-border text-2xl text-melori-muted">
                  +
                </span>
                <div>
                  <p className="text-[13px] font-semibold">Open seat</p>
                  <p className="inline-flex items-center gap-1 text-xs text-melori-muted">
                    <RoleIcon roleId={r.id} px={8} /> First {r.label}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">The Drop</h2>
          <Link href="/social/talent/drop" className="inline-flex h-11 items-center text-sm font-semibold text-[#FF7A1A]">
            See all →
          </Link>
        </div>
        {latest.length === 0 && !loading && (
          <p className="text-sm text-melori-muted">No drops yet. Be the first to share a song, flyer or video.</p>
        )}
        {latest.map((d) => {
          const meta = DROP_META[d.kind];
          const sub =
            d.kind === "event"
              ? [eventDateLabel(d.event_date), d.author?.display_name].filter(Boolean).join(" · ")
              : d.author?.display_name;
          return (
            <Link
              key={d.id}
              href="/social/talent/drop"
              className="flex items-center gap-3 rounded-2xl border border-melori-border bg-melori-surface p-3"
            >
              <span className="h-12 w-12 shrink-0 rounded-xl" style={{ background: meta.color }} aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-[11px] font-bold tracking-widest" style={{ color: meta.color }}>{meta.tag}</span>
                <span className="block truncate text-sm font-semibold">{d.title}</span>
                <span className="block truncate text-xs text-melori-muted">{sub}</span>
              </span>
            </Link>
          );
        })}
        <Link
          href={hasBadge ? "/social/talent/drop" : "/social/talent/claim"}
          className="flex h-12 items-center justify-center rounded-full border border-dashed border-melori-border text-sm font-semibold"
        >
          + Drop a song, flyer or video
        </Link>
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="talent-artists">
        <div className="flex items-center justify-between">
          <h2 id="talent-artists" className="text-xl font-semibold">Artists on Melori</h2>
          <Link href="/artists" className="inline-flex h-11 items-center text-sm font-semibold text-[#FF7A1A]">
            All artists →
          </Link>
        </div>
        {artists.length > 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {artists.slice(0, 12).map((a) => (
              <ArtistCard key={a.id} artist={a} />
            ))}
          </div>
        ) : (
          <Link href="/artists" className="flex h-12 items-center justify-center rounded-full border border-melori-border text-sm font-semibold">
            Browse artists
          </Link>
        )}
      </section>
    </div>
  );
}
