// Gallery videos (profile_gallery rows with media_type "video") keep their
// file in image_url. Visitors' tiles used to look only at video_url, so every
// gallery video rendered "No preview" on someone else's profile.
import assert from "node:assert/strict";
import { resolveTileMedia } from "../src/components/social/profile/ProfileContentTile";

const g = "https://x/covers/gallery/u/clip.mov";

// Gallery video, no poster -> plays the gallery file.
let m = resolveTileMedia("photo", { id: "1", image_url: g, media_type: "video" });
assert.deepEqual(m, { imgSrc: "", videoSrc: g, isVideo: true });

// Gallery photo -> image.
m = resolveTileMedia("photo", { id: "2", image_url: "a.jpg", media_type: "photo" });
assert.deepEqual(m, { imgSrc: "a.jpg", videoSrc: "", isVideo: false });

// Legacy gallery row with no media_type -> image.
m = resolveTileMedia("photo", { id: "3", image_url: "b.jpg" });
assert.equal(m.isVideo, false);

// Mirror reel with poster.
m = resolveTileMedia("video", { id: "4", video_url: "r.mp4", thumbnail_url: "r.jpg" });
assert.deepEqual(m, { imgSrc: "r.jpg", videoSrc: "r.mp4", isVideo: true });

// Mirror reel without poster -> first-frame video.
m = resolveTileMedia("video", { id: "5", video_url: "r.mp4" });
assert.deepEqual(m, { imgSrc: "", videoSrc: "r.mp4", isVideo: true });

console.log("profile-tile-media: 5 assertions passed");
