"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X, Video, Mic, Upload, Circle, Square, Youtube } from "lucide-react";
import { useAuth } from "@/components/social/providers/AuthProvider";
import { authFetch } from "@/lib/authClient";
import { parseYouTubeUrl } from "@/lib/youtube";
import {
  MediaCaptureUnavailableError,
  requestUserMedia,
} from "@/lib/mediaCapture";
import { isVerticalFromDimensions } from "@/lib/videoOrientation";

type Mode = "video" | "audio" | "file" | "youtube";
type MediaType = "video" | "audio";

const MAX_SECONDS: Record<MediaType, number> = { video: 60, audio: 120 };

// Reels should stay lightweight. Reject oversized uploads on the client before
// we ever start a multi-hundred-MB transfer (a 732 MB clip makes tiles blank
// and playback hang). Recorded clips are already short, so this only guards the
// "Upload File" path.
const MAX_UPLOAD_BYTES = 200 * 1024 * 1024; // 200 MB

// One decode, two answers: the first visible frame as a JPEG poster, and the
// clip's real pixel dimensions.
//
// The dimensions matter as much as the poster. Recorded clips were being played
// inside a fixed 9:16 portrait stage regardless of how they were actually shot,
// so anything landscape shrank until its *width* fit and left thick black bars
// above and below — the "why is my video so small" report. Measuring here lets
// the feed give a landscape clip a landscape frame.
//
// Best-effort throughout: any failure returns nulls so publishing still
// succeeds, just without a thumbnail or an orientation hint.
type VideoProbe = {
  poster: Blob | null;
  width: number | null;
  height: number | null;
};

async function probeVideo(source: Blob | File): Promise<VideoProbe> {
  return new Promise((resolve) => {
    let width: number | null = null;
    let height: number | null = null;
    let settled = false;

    const done = (poster: Blob | null) => {
      if (settled) return;
      settled = true;
      resolve({ poster, width, height });
    };

    try {
      const url = URL.createObjectURL(source);
      const video = document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.preload = "metadata";
      video.src = url;

      const cleanup = () => URL.revokeObjectURL(url);
      const fail = () => {
        cleanup();
        done(null);
      };

      // Dimensions land with metadata, before any frame is decodable, so
      // orientation survives even when the poster draw later fails.
      video.onloadedmetadata = () => {
        width = video.videoWidth || null;
        height = video.videoHeight || null;
      };

      video.onloadeddata = () => {
        width = video.videoWidth || width;
        height = video.videoHeight || height;
        // Seek slightly in so we don't grab a black leading frame.
        const target = Math.min(0.1, (video.duration || 1) / 2);
        const onSeeked = () => {
          try {
            const canvas = document.createElement("canvas");
            canvas.width = video.videoWidth || 720;
            canvas.height = video.videoHeight || 1280;
            const ctx = canvas.getContext("2d");
            if (!ctx) return fail();
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            canvas.toBlob(
              (blob) => {
                cleanup();
                done(blob);
              },
              "image/jpeg",
              0.8,
            );
          } catch {
            fail();
          }
        };
        video.onseeked = onSeeked;
        try {
          video.currentTime = target;
        } catch {
          onSeeked();
        }
      };
      video.onerror = fail;
      // Safety timeout so a stuck decode never blocks publishing.
      setTimeout(fail, 8000);
    } catch {
      done(null);
    }
  });
}

function pickVideoMime(): string {
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
    "video/mp4",
  ];
  return candidates.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
}

function pickAudioMime(): string {
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
  return candidates.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
}

// Where the round + sits.
//   "default" — fixed to the screen, bottom right (the /social/video page).
//   "mirror"  — anchored to the Mirror feed's own frame, top right, under each
//               card's sound and text buttons. Fixed to the screen it landed
//               right on top of the card's Share button, and it drifted onto
//               the ⋮ menu when the Android beta banner was closed, because
//               the cards move with that banner and a fixed button does not
//               (Karl, 7 Dec 2026).
type Placement = "default" | "mirror";

export default function CreatePostButton({
  placement = "default",
}: { placement?: Placement } = {}) {
  const { user } = useAuth();
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("video");
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pickedFile, setPickedFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const livePreviewRef = useRef<HTMLVideoElement>(null);

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const resetCapture = useCallback(() => {
    clearTimer();
    setRecording(false);
    setElapsed(0);
    setRecordedBlob(null);
    setPickedFile(null);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    chunksRef.current = [];
    recorderRef.current = null;
  }, [clearTimer]);

  const cleanup = useCallback(() => {
    try {
      recorderRef.current?.stop();
    } catch {
      /* already stopped */
    }
    stopStream();
    resetCapture();
    setError(null);
  }, [stopStream, resetCapture]);

  const closeModal = useCallback(() => {
    cleanup();
    setTitle("");
    setYoutubeUrl("");
    setOpen(false);
  }, [cleanup]);

  // Release the camera/mic if the component unmounts while open.
  useEffect(() => cleanup, [cleanup]);

  // Escape to close.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeModal();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, closeModal]);

  // Start (or stop) the live camera/mic preview when switching modes.
  const startLivePreview = useCallback(
    async (m: Mode) => {
      stopStream();
      setError(null);
      // Neither the file picker nor a YouTube link needs the camera/mic.
      if (m === "file" || m === "youtube") return;
      try {
        // Ask for a portrait HD frame explicitly. A bare `{ video: true }`
        // takes the browser default — roughly 640x480 landscape — which then
        // letterboxes into the feed's 9:16 stage and reads as a tiny strip of
        // video. These are `ideal`, not `exact`, so a camera that cannot hit
        // them (most laptop webcams are physically landscape) still opens; the
        // orientation we measure at publish time is what corrects those.
        const constraints: MediaStreamConstraints =
          m === "video"
            ? {
                video: {
                  facingMode: "user",
                  width: { ideal: 1080 },
                  height: { ideal: 1920 },
                  aspectRatio: { ideal: 9 / 16 },
                },
                audio: true,
              }
            : { audio: true };
        const stream = await requestUserMedia(constraints);
        streamRef.current = stream;
        if (m === "video" && livePreviewRef.current) {
          livePreviewRef.current.srcObject = stream;
          livePreviewRef.current.play().catch(() => {});
        }
      } catch (err) {
        // An unsupported container reports WHY (and how to fix it); an ordinary
        // denial keeps the shorter permission hint.
        setError(
          err instanceof MediaCaptureUnavailableError
            ? err.message
            : "Camera/mic blocked. Grant permission or use Upload File instead.",
        );
      }
    },
    [stopStream],
  );

  const switchMode = useCallback(
    (m: Mode) => {
      resetCapture();
      setMode(m);
      void startLivePreview(m);
    },
    [resetCapture, startLivePreview],
  );

  const startRecording = useCallback(() => {
    const stream = streamRef.current;
    if (!stream) {
      void startLivePreview(mode);
      return;
    }
    const mimeType = mode === "video" ? pickVideoMime() : pickAudioMime();
    const kind: MediaType = mode === "video" ? "video" : "audio";
    chunksRef.current = [];
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(
        stream,
        mimeType ? { mimeType } : undefined,
      );
    } catch {
      setError("Recording is not supported in this browser.");
      return;
    }
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, {
        type: mimeType || (kind === "video" ? "video/webm" : "audio/webm"),
      });
      setRecordedBlob(blob);
      setPreviewUrl(URL.createObjectURL(blob));
      // Free the camera light once we have the clip; review uses the blob URL.
      stopStream();
    };
    recorder.start();
    recorderRef.current = recorder;
    setRecording(true);
    setElapsed(0);
    clearTimer();
    timerRef.current = setInterval(() => {
      setElapsed((prev) => {
        const next = prev + 1;
        if (next >= MAX_SECONDS[kind]) {
          stopRecording();
        }
        return next;
      });
    }, 1000);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, startLivePreview, clearTimer, stopStream]);

  const stopRecording = useCallback(() => {
    clearTimer();
    setRecording(false);
    try {
      recorderRef.current?.stop();
    } catch {
      /* ignore */
    }
  }, [clearTimer]);

  const reRecord = useCallback(() => {
    resetCapture();
    void startLivePreview(mode);
  }, [resetCapture, startLivePreview, mode]);

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setError(null);
    if (file && file.size > MAX_UPLOAD_BYTES) {
      // Reset the input so the same oversized file can be re-picked after the
      // user trims it, and surface a clear limit instead of silently uploading
      // a huge clip that later renders as a blank tile.
      e.target.value = "";
      setPickedFile(null);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setError(
        `That file is ${(file.size / (1024 * 1024)).toFixed(0)}MB. Reels must be under ${MAX_UPLOAD_BYTES / (1024 * 1024)}MB — please trim or compress it.`,
      );
      return;
    }
    setPickedFile(file);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return file ? URL.createObjectURL(file) : null;
    });
  };

  // Artist-only: publish a YouTube link as a Mirror post. Nothing is uploaded —
  // the server re-validates the URL, extracts the id, and stores the canonical
  // watch URL plus the YouTube thumbnail. Title is optional here because the
  // server falls back to the video's own title via oEmbed.
  const publishYouTube = useCallback(async () => {
    const parsed = parseYouTubeUrl(youtubeUrl);
    if (!parsed) {
      setError("That doesn't look like a YouTube video link.");
      return;
    }

    setPublishing(true);
    setError(null);
    try {
      const res = await authFetch("/api/social/videos/youtube", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: parsed.url, title: title.trim() }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error ?? "Could not publish your post.");
      }
      closeModal();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setPublishing(false);
    }
  }, [youtubeUrl, title, closeModal, router]);

  const publish = useCallback(async () => {
    if (mode === "youtube") {
      await publishYouTube();
      return;
    }

    const trimmed = title.trim();
    if (!trimmed) {
      setError("Add a title first.");
      return;
    }
    const source: Blob | File | null =
      mode === "file" ? pickedFile : recordedBlob;
    if (!source) {
      setError("Record or choose a file first.");
      return;
    }

    const mediaType: MediaType =
      mode === "audio"
        ? "audio"
        : mode === "video"
          ? "video"
          : source.type.startsWith("audio/")
            ? "audio"
            : "video";

    const ext =
      source instanceof File && source.name.includes(".")
        ? source.name.split(".").pop()
        : mediaType === "audio"
          ? "webm"
          : "webm";
    const filename =
      source instanceof File
        ? source.name
        : `recording-${Date.now()}.${ext}`;
    const contentType = source.type || "application/octet-stream";

    setPublishing(true);
    setError(null);
    try {
      const urlRes = await authFetch("/api/social/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename, type: mediaType }),
      });
      if (!urlRes.ok) {
        const d = await urlRes.json().catch(() => ({}));
        throw new Error(d.error ?? "Could not get an upload URL.");
      }
      const { signedUrl, publicUrl } = await urlRes.json();

      const putRes = await fetch(signedUrl, {
        method: "PUT",
        body: source,
        headers: { "Content-Type": contentType },
      });
      if (!putRes.ok) throw new Error("Upload failed — please try again.");

      // For video reels, capture a poster frame client-side and upload it so
      // grids can show a real thumbnail instead of trying to paint an .mp4 in
      // an <img>. Best-effort: any failure here just leaves thumbnail_url null.
      let thumbnailUrl: string | null = null;
      // null = unknown, and the player falls back to its portrait stage exactly
      // as it does for every post published before this measurement existed.
      let isVertical: boolean | null = null;
      if (mediaType === "video") {
        try {
          const { poster, width, height } = await probeVideo(source);
          isVertical = isVerticalFromDimensions(width, height);
          if (poster) {
            const thumbName = `${filename.replace(/\.[^.]+$/, "")}_poster.jpg`;
            const thumbUrlRes = await authFetch("/api/social/upload-url", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ filename: thumbName, type: "thumbnail" }),
            });
            if (thumbUrlRes.ok) {
              const { signedUrl: thumbSigned, publicUrl: thumbPublic } =
                await thumbUrlRes.json();
              const thumbPut = await fetch(thumbSigned, {
                method: "PUT",
                body: poster,
                headers: { "Content-Type": "image/jpeg" },
              });
              if (thumbPut.ok) thumbnailUrl = thumbPublic;
            }
          }
        } catch {
          /* poster is optional — publish without it */
        }
      }

      const saveRes = await authFetch("/api/social/videos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: trimmed,
          video_url: publicUrl,
          media_type: mediaType,
          thumbnail_url: thumbnailUrl,
          is_vertical: isVertical,
        }),
      });
      if (!saveRes.ok) {
        const d = await saveRes.json().catch(() => ({}));
        throw new Error(d.error ?? "Could not publish your post.");
      }

      closeModal();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setPublishing(false);
    }
  }, [title, mode, pickedFile, recordedBlob, closeModal, router, publishYouTube]);

  const handleFabClick = () => {
    if (!user) {
      router.push("/social/auth");
      return;
    }
    setOpen(true);
    setMode("video");
    void startLivePreview("video");
  };

  // Hide entirely for logged-out users; they can still browse the feed.
  if (!user) return null;

  const mmss = (s: number) =>
    `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const hasClip = mode === "file" ? !!pickedFile : !!recordedBlob;

  // Linking a YouTube video is artist tooling (POST /api/social/videos/youtube
  // is gated on requireAuth), so the tab only appears for artists and admins.
  // The server re-checks — this just avoids offering an action that would 403.
  const canPostYouTube = user.role === "artist" || user.role === "admin";

  const tabs: { key: Mode; label: string; icon: typeof Video }[] = [
    { key: "video", label: "Record Video", icon: Video },
    { key: "audio", label: "Record Audio", icon: Mic },
    { key: "file", label: "Upload File", icon: Upload },
    ...(canPostYouTube
      ? [{ key: "youtube" as Mode, label: "YouTube Link", icon: Youtube }]
      : []),
  ];

  const parsedYouTube = mode === "youtube" ? parseYouTubeUrl(youtubeUrl) : null;
  const canPublish =
    mode === "youtube" ? !!parsedYouTube : hasClip && !!title.trim();

  return (
    <>
      {placement === "mirror" ? (
        // Same box as MirrorFeed's `.mirror-viewport`, so `top-28` is always
        // measured from the top of the visible card. No z-index on the
        // wrapper: it must not open a stacking context, and pointer events
        // pass through it to the video underneath.
        <div className="mirror-viewport pointer-events-none absolute inset-x-0 top-0">
          <button
            type="button"
            onClick={handleFabClick}
            aria-label="Post to feed"
            className="pointer-events-auto absolute top-28 right-4 md:fixed md:top-auto md:bottom-28 md:right-8 z-[60] flex items-center justify-center w-14 h-14 rounded-full btn-primary shadow-2xl shadow-melori-purple/40 hover:scale-105 transition"
          >
            <Plus className="w-7 h-7" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleFabClick}
          aria-label="Post to feed"
          className="fixed bottom-44 right-4 md:bottom-28 md:right-8 z-[60] flex items-center justify-center w-14 h-14 rounded-full btn-primary shadow-2xl shadow-melori-purple/40 hover:scale-105 transition"
        >
          <Plus className="w-7 h-7" />
        </button>
      )}

      {open && (
        <div
          className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm sm:p-4"
          onClick={closeModal}
        >
          <div
            className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-melori-elevated border border-melori-border p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">Post to feed</h3>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close"
                className="p-2 rounded-lg hover:bg-white/5 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Mode tabs */}
            <div
              className={`grid gap-2 mb-4 ${
                tabs.length === 4 ? "grid-cols-4" : "grid-cols-3"
              }`}
            >
              {tabs.map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => switchMode(key)}
                  className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-3 text-xs font-medium transition ${
                    mode === key
                      ? "border-melori-purple bg-melori-purple/15 text-white"
                      : "border-melori-border text-melori-muted hover:bg-white/5"
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-center leading-tight">{label}</span>
                </button>
              ))}
            </div>

            {/* Capture / review area */}
            <div className="mb-4">
              {mode === "video" && (
                <div className="relative w-full aspect-[9/16] max-h-[45vh] rounded-xl overflow-hidden bg-melori-void border border-melori-border">
                  {previewUrl ? (
                    <video
                      src={previewUrl}
                      controls
                      playsInline
                      className="h-full w-full object-contain bg-black"
                    />
                  ) : (
                    <video
                      ref={livePreviewRef}
                      muted
                      autoPlay
                      playsInline
                      className="h-full w-full object-cover"
                    />
                  )}
                  {recording && (
                    <span className="absolute top-2 left-2 flex items-center gap-1 rounded-full bg-black/60 px-2 py-1 text-xs text-white">
                      <Circle className="w-3 h-3 fill-red-500 text-red-500 animate-pulse" />
                      {mmss(elapsed)} / {mmss(MAX_SECONDS.video)}
                    </span>
                  )}
                </div>
              )}

              {mode === "audio" && (
                <div className="w-full rounded-xl bg-melori-void border border-melori-border p-6 flex flex-col items-center gap-3">
                  <div
                    className={`w-20 h-20 rounded-full flex items-center justify-center ${
                      recording
                        ? "bg-red-500/20 animate-pulse"
                        : "bg-melori-purple/20"
                    }`}
                  >
                    <Mic className="w-9 h-9 text-melori-purple" />
                  </div>
                  {recording && (
                    <span className="text-sm text-white">
                      {mmss(elapsed)} / {mmss(MAX_SECONDS.audio)}
                    </span>
                  )}
                  {previewUrl && (
                    <audio src={previewUrl} controls className="w-full mt-2" />
                  )}
                </div>
              )}

              {mode === "file" && (
                <label className="flex flex-col items-center justify-center w-full min-h-[8rem] rounded-xl border border-dashed border-melori-border bg-melori-void px-4 py-6 text-center cursor-pointer hover:border-melori-purple transition">
                  <Upload className="w-7 h-7 text-melori-muted mb-2" />
                  <span className="text-sm text-melori-muted">
                    {pickedFile ? pickedFile.name : "Choose a video or audio file"}
                  </span>
                  <input
                    type="file"
                    accept="video/*,audio/*"
                    className="hidden"
                    onChange={onFileChange}
                  />
                </label>
              )}

              {mode === "youtube" && (
                <div className="w-full rounded-xl border border-melori-border bg-melori-void p-4">
                  <input
                    type="url"
                    inputMode="url"
                    value={youtubeUrl}
                    onChange={(e) => setYoutubeUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=…"
                    className="w-full bg-melori-elevated border border-melori-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-melori-purple transition"
                  />
                  <p className="mt-2 text-xs text-melori-muted">
                    Paste a YouTube watch, Shorts, or youtu.be link. The video
                    plays inline in the Mirror — nothing is re-uploaded.
                  </p>
                  {parsedYouTube && (
                    <img
                      src={parsedYouTube.thumbnailUrl}
                      alt=""
                      className="mt-3 w-full rounded-lg object-cover"
                    />
                  )}
                  {youtubeUrl.trim() && !parsedYouTube && (
                    <p className="mt-2 text-xs text-red-400">
                      That doesn&apos;t look like a YouTube video link.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Capture controls */}
            {mode !== "file" && mode !== "youtube" && (
              <div className="flex justify-center mb-4">
                {!hasClip && !recording && (
                  <button
                    type="button"
                    onClick={startRecording}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-full btn-primary font-semibold text-sm"
                  >
                    <Circle className="w-4 h-4 fill-current" /> Start recording
                  </button>
                )}
                {recording && (
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-red-500 text-white font-semibold text-sm"
                  >
                    <Square className="w-4 h-4 fill-current" /> Stop
                  </button>
                )}
                {hasClip && (
                  <button
                    type="button"
                    onClick={reRecord}
                    className="px-5 py-2.5 rounded-full bg-melori-void/60 border border-melori-border text-sm font-medium hover:bg-white/5 transition"
                  >
                    Re-record
                  </button>
                )}
              </div>
            )}

            {/* Title */}
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              placeholder={
                mode === "youtube"
                  ? "Add a title… (optional — we'll use the video's own)"
                  : "Add a title…"
              }
              className="w-full bg-melori-void/60 border border-melori-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-melori-purple transition"
            />

            {error && (
              <p className="mt-3 rounded-xl bg-red-500/10 border border-red-500/20 p-3 text-sm text-red-400">
                {error}
              </p>
            )}

            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={closeModal}
                disabled={publishing}
                className="px-5 py-2.5 rounded-full bg-melori-void/60 border border-melori-border text-sm font-medium hover:bg-white/5 transition disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={publish}
                disabled={publishing || !canPublish}
                className="btn-primary px-6 py-2.5 rounded-full font-semibold text-sm disabled:opacity-50"
              >
                {publishing ? "Posting…" : "Post"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
