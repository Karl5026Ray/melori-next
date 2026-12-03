"use client";

import { Heart, MessageCircle, Play } from "lucide-react";

// A single square media tile used across the profile grids (Reels, Photos,
// Liked, Shared, Saves). Content is polymorphic: a "video" (Mirror reel) shows
// its thumbnail with a play badge; a "photo" shows the gallery image.
export type TileContent = {
  id: string;
  // video fields
  title?: string | null;
  thumbnail_url?: string | null;
  video_url?: string | null;
  comments_count?: number | null;
  // photo fields
  image_url?: string | null;
  // shared
  media_type?: string | null;
  likes_count?: number | null;
};

// How a tile's media should be shown. Two shapes of "video" reach the grids:
//   - Mirror reels (type "video"): video_url + optional thumbnail_url.
//   - Gallery uploads (type "photo") whose media_type is "video": the file is
//     in image_url, because profile_gallery stores every upload there.
// Gallery videos stay type "photo" so likes/comments hit the gallery tables,
// but they must render as video — an .mp4/.mov in an <img> shows nothing.
// A video with no poster paints its first frame via a muted <video>.
export function resolveTileMedia(
  type: "video" | "photo",
  content: TileContent,
): { imgSrc: string; videoSrc: string; isVideo: boolean } {
  if (type === "video") {
    return {
      imgSrc: content.thumbnail_url || "",
      videoSrc: content.video_url || "",
      isVideo: true,
    };
  }
  if (content.media_type === "video") {
    return {
      imgSrc: content.thumbnail_url || "",
      videoSrc: content.video_url || content.image_url || "",
      isVideo: true,
    };
  }
  return { imgSrc: content.image_url || "", videoSrc: "", isVideo: false };
}

export default function ProfileContentTile({
  type,
  content,
  onOpen,
}: {
  type: "video" | "photo";
  content: TileContent;
  onOpen?: (content: TileContent, type: "video" | "photo") => void;
}) {
  const { imgSrc, videoSrc, isVideo } = resolveTileMedia(type, content);
  const videoFallback = imgSrc ? "" : videoSrc;

  return (
    <button
      type="button"
      onClick={() => onOpen?.(content, type)}
      className="group relative aspect-square overflow-hidden rounded-xl bg-melori-void/60 border border-melori-border"
    >
      {imgSrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imgSrc}
          alt={content.title ?? ""}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          loading="lazy"
        />
      ) : videoFallback ? (
        <video
          src={`${videoFallback}#t=0.1`}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          muted
          playsInline
          preload="metadata"
          tabIndex={-1}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-melori-muted text-xs">
          No preview
        </div>
      )}

      {isVideo && (
        <span className="absolute right-2 top-2 rounded-full bg-black/60 p-1.5 backdrop-blur">
          <Play className="h-3.5 w-3.5 fill-white text-white" />
        </span>
      )}

      {/* Hover overlay with quick stats */}
      <span className="absolute inset-0 flex items-end justify-start gap-3 bg-gradient-to-t from-black/70 to-transparent p-2 opacity-0 transition-opacity group-hover:opacity-100">
        <span className="flex items-center gap-1 text-xs font-semibold text-white">
          <Heart className="h-3.5 w-3.5" />
          {content.likes_count ?? 0}
        </span>
        <span className="flex items-center gap-1 text-xs font-semibold text-white">
          <MessageCircle className="h-3.5 w-3.5" />
          {content.comments_count ?? 0}
        </span>
      </span>
    </button>
  );
}
