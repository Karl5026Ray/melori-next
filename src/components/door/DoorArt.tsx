import type { ReactNode } from "react";
import CinemaPhoneSample from "@/components/marketing/samples/CinemaPhoneSample";
import SpacesPhoneSample from "@/components/marketing/samples/SpacesPhoneSample";
import { imgAt, imgProps } from "@/lib/img";
import { DOOR_PHOTOS } from "@/lib/homeDoor";

// The Cinema and Live Rooms doors (Karl's brief, 26 Dec 2026): people on the
// left, and on the right what they see on their phones. Decorative: the card
// around it already names the room, so none of this is read out.

function PhotoWithPhone({
  photo,
  phone,
  testId,
  bigPhone = false,
}: {
  photo: ReactNode;
  phone: ReactNode;
  testId: string;
  bigPhone?: boolean;
}) {
  return (
    <div className="absolute inset-0 flex" aria-hidden data-testid={testId}>
      <div className={`relative h-full ${bigPhone ? "w-[56%]" : "w-[64%]"}`}>
        {photo}
        {/* The real ribbon-M, on the photo: the room itself has no logo. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={imgAt("/logo/logo.png", 64)} alt="" loading="lazy" className="absolute bottom-2 left-2 h-7 w-7 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]" />
      </div>
      {/* The real sample screen, shrunk. It runs off the bottom on purpose. */}
      <div className="relative flex-1 overflow-hidden">
        <div className={`absolute left-1/2 top-2.5 w-[280px] origin-top -translate-x-1/2 ${bigPhone ? "scale-[0.52]" : "scale-[0.41]"}`}>{phone}</div>
      </div>
    </div>
  );
}

/** Four people in four places, on their phones. */
export function Listeners({ sizes, className = "" }: { sizes: string; className?: string }) {
  return (
    <div className={`grid grid-cols-2 grid-rows-2 gap-1 ${className}`}>
      {DOOR_PHOTOS.listeners.map((src) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={src} {...imgProps(src, sizes)} alt="" loading="lazy" className="h-full min-h-0 w-full object-cover object-[50%_25%]" />
      ))}
    </div>
  );
}

export function LiveDoorArt() {
  return <PhotoWithPhone testId="door-live-art" photo={<Listeners sizes="128px" className="h-full" />} phone={<SpacesPhoneSample />} />;
}

export function CinemaDoorArt() {
  return (
    <PhotoWithPhone
      testId="door-cinema-art"
      bigPhone
      // eslint-disable-next-line @next/next/no-img-element
      photo={<img {...imgProps(DOOR_PHOTOS.cinema, "320px")} alt="" loading="lazy" className="h-full w-full object-cover" />}
      phone={<CinemaPhoneSample />}
    />
  );
}
