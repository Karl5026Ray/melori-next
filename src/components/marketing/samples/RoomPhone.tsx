import type { ReactNode } from "react";
import { ChevronDown, Hand, MoreHorizontal, Send, Share2, Smile } from "lucide-react";
import { imgAt } from "@/lib/img";
import type { SpaceParticipant } from "@/types/social";

// The phone around the Spaces and Cinema samples. What is on it is the room
// itself (Karl, 26 Dec 2026: "show actual samples without extra colorful
// screens that are not correct"): the samples render the same stage, listener
// and chat components a member sees, at a real 390x844 phone size, shrunk to
// fit. The header, composer and dock below are the only copies, because the
// room screens keep theirs inline (SpacesRoomScreen, CinemaRoomScreen).
//
// Only Karl's own artists and the four people in the Live Rooms photos appear,
// never a member or another celebrity.

const STORE = "https://ouvovhwizsuhjxxmccex.supabase.co/storage/v1/object/public";
const FACE = {
  karl: ["Karl Ray", `${STORE}/covers/avatars/ad930dea-5192-48ed-b4ae-cfeefd43e01f/1783512498866_IMG_8437.jpeg`],
  kaiel: ["KAIEL R", `${STORE}/images/kaiel-r/remade/cover.jpg`],
  gloria: [
    "Gloria Joy Rivers",
    "https://d8j0ntlcm91z4.cloudfront.net/user_3C824MA2Eop0x7WxaEvQsGgjPws/hf_20261022_133924_0cbf3959-7826-49fb-822c-4908d7cdeba5_min.webp",
  ],
  rah: ["RAH", `${STORE}/covers/1795670400003_rah-im-still-here.jpg`],
  shadai: ["SHADAI", `${STORE}/covers/avatars/a6b8d321-1a45-44e2-a274-adca495ddded/shadai_avatar_v2.jpg`],
  // The four people in DOOR_PHOTOS.listeners, in the same order.
  renee: ["Renee", "https://d2ol7oe51mr4n9.cloudfront.net/user_3C824MA2Eop0x7WxaEvQsGgjPws/fd6e63c9-92fb-4d1f-aa9b-836a735ad56c.jpg"],
  marcus: ["Marcus", "https://d2ol7oe51mr4n9.cloudfront.net/user_3C824MA2Eop0x7WxaEvQsGgjPws/804d60ff-f85e-4a18-b9fa-5d198b99b964.jpg"],
  jaylen: ["Jaylen", "https://d2ol7oe51mr4n9.cloudfront.net/user_3C824MA2Eop0x7WxaEvQsGgjPws/97e68617-a7a5-43b6-933d-b7e0bf06f85f.jpg"],
  gwen: ["Gwen", "https://d2ol7oe51mr4n9.cloudfront.net/user_3C824MA2Eop0x7WxaEvQsGgjPws/f54a73e5-8c88-410a-a403-490f72d5c0c4.jpg"],
} as const;
type ArtistKey = keyof typeof FACE;

const EPOCH = "2026-12-26T00:00:00.000Z";

export function person(key: ArtistKey, more: Partial<SpaceParticipant> = {}): SpaceParticipant {
  const [name, src] = FACE[key];
  return {
    id: key,
    space_id: "sample",
    user_id: key,
    role: "audience",
    joined_at: EPOCH,
    left_at: null,
    is_speaking: false,
    is_muted: false,
    has_raised_hand: false,
    user: {
      id: key,
      username: name,
      display_name: name,
      avatar_url: imgAt(src, 256),
      role: "artist",
      bio: null,
      verified: false,
      followers_count: 0,
      following_count: 0,
    },
    ...more,
  };
}

export function line(key: ArtistKey, body: string) {
  const [name, src] = FACE[key];
  return { id: `${key}-${body}`, user_id: key, author_display: name, avatar_url: imgAt(src, 64), body, created_at: EPOCH };
}

const ROUND = "grid h-12 w-12 shrink-0 place-items-center rounded-full border border-melori-border bg-melori-elevated text-melori-text";

export default function RoomPhone({
  label,
  title,
  meta,
  testId,
  children,
}: {
  label: string;
  title: string;
  meta: string;
  testId: string;
  children: ReactNode;
}) {
  return (
    <figure className="mx-auto w-[280px] shrink-0">
      <div className="rounded-[2.6rem] border border-white/15 bg-black p-[10px]">
        <div className="relative h-[563px] w-[258px] overflow-hidden rounded-[2rem] bg-melori-void">
          {/* A picture of the room, not a working one: nothing in it takes a tap. */}
          <div
            inert
            data-testid={testId}
            className="absolute left-0 top-0 flex h-[851px] w-[390px] origin-top-left scale-[0.6615] flex-col bg-melori-void pt-7 text-left text-melori-text"
          >
            <div className="flex w-full shrink-0 items-center gap-2.5 px-4 pb-2 pt-1">
              <span className="-ml-2 grid h-10 w-10 shrink-0 place-items-center">
                <ChevronDown className="h-6 w-6" strokeWidth={2.5} />
              </span>
              <span className="shrink-0 rounded bg-melori-danger px-1.5 py-0.5 text-[11px] font-bold tracking-[0.08em] text-white">
                LIVE
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-bold leading-tight">{title}</p>
                <p className="truncate text-xs text-melori-muted">{meta}</p>
              </div>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-melori-border bg-melori-elevated">
                <Share2 className="h-[18px] w-[18px]" />
              </span>
              <span className="grid h-10 w-10 shrink-0 place-items-center">
                <MoreHorizontal className="h-6 w-6" />
              </span>
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-4 pb-2">{children}</div>

            <div className="shrink-0 border-t border-melori-border px-4 pb-3 pt-2">
              <div className="flex h-11 items-center gap-1.5 rounded-full bg-melori-elevated pl-4 pr-1.5">
                <span className="flex-1 text-[15px] text-melori-muted">Say something to the room</span>
                <span className="grid h-8 place-items-center rounded-full bg-melori-purple px-3.5 text-white opacity-35">
                  <Send className="h-4 w-4" />
                </span>
              </div>
              <div className="flex min-h-[56px] items-center gap-2 pt-1.5">
                <span className="flex h-12 items-center gap-1.5 pl-1 text-red-300">
                  <span className="text-base leading-none">✌️</span>
                  <span className="text-[15px] font-semibold">Leave quietly</span>
                </span>
                <span className="flex-1" />
                <span className={ROUND}>
                  <Smile className="h-6 w-6" />
                </span>
                <span className={ROUND}>
                  <Hand className="h-6 w-6" />
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <figcaption className="mt-3 text-center text-xs text-text-secondary">{label}</figcaption>
    </figure>
  );
}
