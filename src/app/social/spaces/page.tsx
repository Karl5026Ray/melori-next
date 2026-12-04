import { supabase } from "@/lib/supabase";
import { AUDITION_ROOM_FORMATS } from "@/lib/auditions";
import { SpaceCard } from "@/components/social/spaces/SpaceCard";
import { Plus, Radio, CalendarClock } from "lucide-react";
import Link from "next/link";
import { CINEMA_ROOM_FORMAT } from "@/lib/cinema";
import RoomSamplePeek from "@/components/social/RoomSamplePeek";
import SpacesPhoneSample from "@/components/marketing/samples/SpacesPhoneSample";

// Rendered per-request: this page queries Supabase at request time, so it must
// not be statically prerendered at build time (env vars are runtime-only).
export const dynamic = "force-dynamic";
// Disable Next.js Data Cache for this route so newly-created live spaces
// appear immediately instead of a stale (empty) cached fetch result.
export const revalidate = 0;

type Tab = "live" | "scheduled";

async function getSpaces(tab: Tab) {
  const query = supabase
    .from("spaces")
    .select(
      `
      *,
      host:profiles!spaces_host_id_fkey(id, display_name, avatar_url, role, verified)
    `,
    )
    .eq("status", tab === "scheduled" ? "scheduled" : "live")
    // Cinema rooms are `spaces` rows, so an unfiltered query listed watch
    // parties here alongside audio rooms. Cinema is its own destination with
    // its own discover screen at /social/cinema; it does not belong in the
    // Spaces list.
    //
    // Deliberately .or(is.null, neq) and NOT a bare .neq(). `room_format` is
    // nullable and has no default — rooms predating it hold NULL — and in SQL
    // `NULL <> 'cinema'` evaluates to NULL, not true, so a bare .neq() would
    // silently drop every legacy room from this list.
    //
    // MM Auditions rooms (table_read / audition / callback) are excluded the
    // same way: they live at /social/auditions.
    .or(
      `room_format.is.null,room_format.not.in.(${[CINEMA_ROOM_FORMAT, ...AUDITION_ROOM_FORMATS].join(",")})`,
    )
    .order(tab === "scheduled" ? "scheduled_at" : "created_at", {
      ascending: tab === "scheduled",
    })
    .limit(50);

  const { data, error } = await query;

  if (error) {
    console.error("Error fetching spaces:", error);
    return [];
  }

  return data || [];
}

interface PageProps {
  searchParams?: Promise<{ tab?: string }>;
}

export default async function SpacesPage(props: PageProps) {
  const searchParams = await props.searchParams;
  const tab: Tab = searchParams?.tab === "scheduled" ? "scheduled" : "live";
  const spaces = await getSpaces(tab);

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-8 pb-28 md:pb-8 animate-fade-in">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-2xl md:text-3xl font-bold mb-1">
              {tab === "scheduled" ? "Scheduled Spaces" : "Active Spaces"}
            </h2>
            <p className="text-melori-muted text-sm">
              {tab === "scheduled"
                ? "Rooms opening soon. Set a reminder or join when they go live."
                : "Join the conversation. No algorithms. Just music."}
            </p>
          </div>
          <Link
            href="/social/spaces/create"
            className="btn-primary px-6 py-3 rounded-full font-semibold text-sm flex items-center gap-2 shadow-lg"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Start a Space</span>
          </Link>
        </div>

        <div className="mb-6 flex gap-1 rounded-full border border-melori-border bg-melori-elevated/40 p-1 w-fit">
          <Link
            href="/social/spaces"
            className={`px-4 py-1.5 rounded-full text-sm font-medium transition flex items-center gap-2 ${
              tab === "live"
                ? "bg-melori-purple text-white shadow"
                : "text-melori-muted hover:text-melori-text"
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            Live
          </Link>
          <Link
            href="/social/spaces?tab=scheduled"
            className={`px-4 py-1.5 rounded-full text-sm font-medium transition flex items-center gap-2 ${
              tab === "scheduled"
                ? "bg-melori-purple text-white shadow"
                : "text-melori-muted hover:text-melori-text"
            }`}
          >
            <CalendarClock className="w-3.5 h-3.5" />
            Scheduled
          </Link>
        </div>

        <RoomSamplePeek
          defaultOpen={spaces.length === 0}
          title="Live audio — no camera"
          body="You come in listening with your mic off. Raise a hand and the host can bring you up on stage to speak. Chat runs underneath."
          sample={<SpacesPhoneSample />}
        />

        {spaces.length === 0 ? (
          <div className="text-center py-20">
            <div className="w-20 h-20 rounded-full bg-melori-elevated flex items-center justify-center mx-auto mb-4">
              {tab === "scheduled" ? (
                <CalendarClock className="w-10 h-10 text-melori-muted" />
              ) : (
                <Radio className="w-10 h-10 text-melori-muted" />
              )}
            </div>
            <h3 className="text-xl font-bold mb-2">
              {tab === "scheduled"
                ? "Nothing scheduled yet"
                : "No active spaces"}
            </h3>
            <p className="text-melori-muted mb-6">
              {tab === "scheduled"
                ? "Be the first to announce a room."
                : "Be the first to start a conversation."}
            </p>
            <Link
              href="/social/spaces/create"
              className="btn-primary px-6 py-3 rounded-full font-semibold text-sm inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              {tab === "scheduled" ? "Schedule a Space" : "Start a Space"}
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {spaces.map((space) => (
              <SpaceCard key={space.id} space={space} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
