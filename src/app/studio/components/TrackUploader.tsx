"use client";

import { useState, useCallback } from "react";
import { authFetch } from "@/lib/authClient";
import { MAX_AUDIO_BYTES, putWithProgress, validateAudioFile } from "./uploadHelpers";
import ExplicitChoice from "./ExplicitChoice";

interface UploadState {
  file: File | null;
  title: string;
  artist: string;
  album: string;
  genre: string;
  // null until the artist answers. Required: there is no default, because a
  // silent "no" would let explicit tracks reach the homepage unlabeled.
  explicit: boolean | null;
  releaseDate: string;
  coverArt: File | null;
  uploading: boolean;
  progress: number;
  // Melori Radio show (admin only): files the upload as type 'show', which
  // lists it in the Radio and Music Shows tabs instead of with the songs.
  isShow: boolean;
}

const SHOW_ARTIST = "Karl Ray & Jade";

// Read the file's length in the browser before upload, so the row has a real
// duration (show cards add the parts up). Resolves null if the browser can't
// tell — the upload still goes ahead.
function measureDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const a = new Audio();
    const done = (v: number | null) => {
      URL.revokeObjectURL(url);
      resolve(v);
    };
    a.preload = "metadata";
    a.onloadedmetadata = () =>
      done(Number.isFinite(a.duration) && a.duration > 0 ? a.duration : null);
    a.onerror = () => done(null);
    setTimeout(() => done(null), 15000);
    a.src = url;
  });
}

// `canUploadShows` comes from the Studio page (admins only). The server checks
// the role again before it will file a show, so this only decides what is shown.
export default function TrackUploader({
  canUploadShows = false,
}: {
  canUploadShows?: boolean;
}) {
  const [state, setState] = useState<UploadState>({
    file: null,
    title: "",
    artist: "",
    album: "",
    genre: "",
    explicit: null,
    releaseDate: "",
    coverArt: null,
    uploading: false,
    progress: 0,
    isShow: false,
  });
  const [dragActive, setDragActive] = useState(false);
  const [uploadedTrack, setUploadedTrack] = useState<{
    id: string;
    title: string;
    isShow: boolean;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  }, []);

  // Not memoized: it must call the current handleAudioFile, which reads
  // canUploadShows. That prop starts false and turns true once the Studio page
  // finds the admin role, so a handler frozen at first render would still
  // apply the 100MB song cap to a show dropped in by an admin.
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    const files = e.dataTransfer.files;
    if (files?.[0]) {
      handleAudioFile(files[0]);
    }
  };

  const handleAudioFile = (file: File) => {
    // Show uploaders may pick a long file before ticking "show"; the song
    // cap is enforced again at upload time if the box stays unticked.
    const msg = validateAudioFile(file, { isShow: canUploadShows });
    if (msg) {
      setError(msg);
      return;
    }

    // Auto-fill title from filename
    const baseName = file.name.replace(/\.[^/.]+$/, "").replace(/[_-]/g, " ").replace(/\s+/g, " ").trim();
    setError(null);
    setState((prev) => ({
      ...prev,
      file,
      title: baseName,
    }));
  };

  const handleUpload = async () => {
    if (!state.file || !state.title) {
      setError("Please select an audio file and enter a title.");
      return;
    }
    if (state.explicit === null) {
      setError("Please choose whether this track has explicit content.");
      return;
    }
    if (!state.isShow && state.file.size > MAX_AUDIO_BYTES) {
      setError(
        canUploadShows
          ? "Songs must be 100MB or under. For a Melori Radio show, tick the show box (shows can be up to 500MB)."
          : "File exceeds the 100MB limit.",
      );
      return;
    }
    if (state.isShow && !state.album.trim()) {
      setError("Give the show a name, e.g. Melori Radio Show 3.");
      return;
    }

    setError(null);
    setState((prev) => ({ ...prev, uploading: true, progress: 0 }));

    try {
      const duration = await measureDuration(state.file);
      // 1. Get signed URL for audio upload
      const audioRes = await authFetch("/api/studio/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: state.file.name,
          contentType: state.file.type,
          type: "audio",
        }),
      });
      if (!audioRes.ok) {
        const d = await audioRes.json().catch(() => ({}));
        throw new Error(d.error ?? "Could not get an upload URL.");
      }
      const { signedUrl: audioSignedUrl, publicUrl: audioPublicUrl, path: audioPath } = await audioRes.json();

      // 2. Upload audio to Supabase Storage with real progress.
      await putWithProgress(audioSignedUrl, state.file, (pct) =>
        setState((prev) => ({ ...prev, progress: pct })),
      );

      // 3. Upload cover art if provided
      let coverPublicUrl = null;
      if (state.coverArt) {
        const coverRes = await authFetch("/api/studio/upload-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            filename: state.coverArt.name,
            contentType: state.coverArt.type,
            type: "cover",
          }),
        });
        if (!coverRes.ok) {
          const d = await coverRes.json().catch(() => ({}));
          throw new Error(d.error ?? "Could not get a cover upload URL.");
        }
        const { signedUrl: coverSignedUrl, publicUrl: coverUrl } = await coverRes.json();

        await putWithProgress(coverSignedUrl, state.coverArt, () => {});
        coverPublicUrl = coverUrl;
      }

      // 4. Create track record in Supabase
      const trackRes = await authFetch("/api/studio/tracks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: state.title,
          artist: state.artist || (state.isShow ? SHOW_ARTIST : "Karl Ray"),
          album: state.album || null,
          duration,
          genre: state.genre || null,
          explicit: state.explicit,
          release_date: state.releaseDate || null,
          file_url: audioPublicUrl,
          file_path: audioPath,
          cover_url: coverPublicUrl,
          // A show goes straight to the Shows tab; a song starts as a draft.
          type: state.isShow ? "show" : state.album ? "album_track" : "single",
          status: state.isShow ? "published" : "draft",
        }),
      });
      if (!trackRes.ok) {
        const d = await trackRes.json().catch(() => ({}));
        throw new Error(d.error ?? "Could not save the track.");
      }

      const trackData = await trackRes.json();
      setState((prev) => ({ ...prev, progress: 100, uploading: false }));
      setUploadedTrack({ id: trackData.id, title: state.title, isShow: state.isShow });

    } catch (err: any) {
      console.error("Upload failed:", err);
      setState((prev) => ({ ...prev, uploading: false }));
      setError(err?.message ?? "Upload failed. Please try again.");
    }
  };

  const genres = [
    "Gospel", "R&B", "Hip-Hop", "Electronic", "Soul", "Jazz", "Pop", "Rock", "Classical", "Children's", "Other"
  ];

  return (
    <div className="max-w-2xl mx-auto">
      {uploadedTrack ? (
        <div className="bg-green-500/10 border border-green-500/30 rounded-2xl p-8 text-center">
          <div className="text-4xl mb-3">🎉</div>
          <h3 className="text-xl font-bold text-green-400 mb-2">Upload Complete!</h3>
          <p className="text-[#ccc] mb-4">
            {uploadedTrack.isShow
              ? `"${uploadedTrack.title}" is live in the Radio and Music Shows tabs.`
              : `"${uploadedTrack.title}" has been uploaded as a draft.`}
          </p>
          <div className="flex gap-3 justify-center">
            <button
              onClick={() => setUploadedTrack(null)}
              className="px-6 py-3 bg-white/5 border border-white/10 rounded-xl font-semibold hover:border-[#c9a96e]/40"
            >
              Upload Another
            </button>
            {uploadedTrack.isShow ? (
              <a
                href="/social/radio"
                className="px-6 py-3 bg-gradient-to-r from-[#c9a96e] to-[#a08050] text-[#0a0a0a] font-bold rounded-xl"
              >
                Open Radio →
              </a>
            ) : (
            <a
              href={`/studio?tab=waveform&track=${uploadedTrack.id}`}
              className="px-6 py-3 bg-gradient-to-r from-[#c9a96e] to-[#a08050] text-[#0a0a0a] font-bold rounded-xl"
            >
              Create Preview →
            </a>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {error && (
            <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-400">
              {error}
            </div>
          )}

          {/* Audio Drop Zone */}
          <div
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-2xl p-10 text-center transition-all cursor-pointer
              ${dragActive
                ? "border-[#c9a96e] bg-[#c9a96e]/5"
                : state.file
                  ? "border-green-500/50 bg-green-500/5"
                  : "border-white/10 hover:border-white/20"
              }`}
          >
            <input
              type="file"
              accept=".mp3,.wav,.flac,audio/*"
              onChange={(e) => e.target.files?.[0] && handleAudioFile(e.target.files[0])}
              className="hidden"
              id="audio-upload"
            />
            <label htmlFor="audio-upload" className="cursor-pointer block">
              <div className="text-4xl mb-3">{state.file ? "🎵" : "📤"}</div>
              <p className="font-semibold text-lg mb-1">
                {state.file ? state.file.name : "Drop your audio file here"}
              </p>
              <p className="text-sm text-[#888]">
                {state.file
                  ? `${(state.file.size / 1024 / 1024).toFixed(1)} MB`
                  : canUploadShows
                    ? "MP3, WAV, or FLAC up to 100MB (shows up to 500MB)"
                    : "MP3, WAV, or FLAC up to 100MB"
                }
              </p>
            </label>
          </div>

          {/* Metadata Form */}
          <div className="bg-white/[0.02] border border-white/[0.08] rounded-2xl p-6 space-y-4">
            <h3 className="font-semibold text-[#c9a96e]">
              {state.isShow ? "Show Details" : "Track Details"}
            </h3>

            {canUploadShows && (
              <label className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={state.isShow}
                  onChange={(e) => {
                    const on = e.target.checked;
                    setState((p) => ({
                      ...p,
                      isShow: on,
                      artist: on && !p.artist ? SHOW_ARTIST : p.artist,
                    }));
                  }}
                  className="mt-1 h-4 w-4 accent-[#c9a96e]"
                />
                <span className="text-sm">
                  <span className="font-semibold text-white">This is a Melori Radio show</span>
                  <span className="block text-[#888]">
                    Goes live in the Radio and Music Shows tabs, not the song shuffle.
                    Use the same show name for every hour so they play together.
                  </span>
                </span>
              </label>
            )}

            <div>
              <div>
                <label className="text-sm text-[#888] block mb-1">Title *</label>
                <input
                  type="text"
                  value={state.title}
                  onChange={(e) => setState((p) => ({ ...p, title: e.target.value }))}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-[#c9a96e]/50"
                  placeholder="Track title"
                />
              </div>
              <div>
                <label className="text-sm text-[#888] block mb-1">Artist</label>
                <input
                  type="text"
                  value={state.artist}
                  onChange={(e) => setState((p) => ({ ...p, artist: e.target.value }))}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-[#c9a96e]/50"
                  placeholder="Artist name"
                />
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="text-sm text-[#888] block mb-1">
                  {state.isShow ? "Show name *" : "Album (optional)"}
                </label>
                <input
                  type="text"
                  value={state.album}
                  onChange={(e) => setState((p) => ({ ...p, album: e.target.value }))}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-[#c9a96e]/50"
                  placeholder={state.isShow ? "Melori Radio Show 3" : "Album name"}
                />
              </div>
              <div>
                <label className="text-sm text-[#888] block mb-1">Genre</label>
                <select
                  value={state.genre}
                  onChange={(e) => setState((p) => ({ ...p, genre: e.target.value }))}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-[#c9a96e]/50"
                >
                  <option value="" className="bg-[#1a1a2e]">Select genre</option>
                  {genres.map((g) => (
                    <option key={g} value={g} className="bg-[#1a1a2e]">{g}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="text-sm text-[#888] block mb-1">Release Date (optional)</label>
                <input
                  type="date"
                  value={state.releaseDate}
                  onChange={(e) => setState((p) => ({ ...p, releaseDate: e.target.value }))}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-[#c9a96e]/50"
                />
              </div>
              <ExplicitChoice
                value={state.explicit}
                onChange={(v) => setState((p) => ({ ...p, explicit: v }))}
              />
            </div>

            {/* Cover Art Upload */}
            <div>
              <label className="text-sm text-[#888] block mb-1">Cover Art (optional)</label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setState((p) => ({ ...p, coverArt: e.target.files?.[0] || null }))}
                className="w-full text-sm text-[#888] file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:bg-white/5 file:text-white hover:file:bg-white/10"
              />
              {state.coverArt && (
                <p className="text-xs text-green-400 mt-1">✓ {state.coverArt.name}</p>
              )}
            </div>
          </div>

          {/* Upload Button */}
          <button
            onClick={handleUpload}
            disabled={state.uploading || !state.file || !state.title || state.explicit === null}
            className="w-full py-4 bg-gradient-to-r from-[#c9a96e] to-[#a08050] text-[#0a0a0a] font-bold text-lg rounded-xl transition-all hover:-translate-y-0.5 hover:shadow-[0_10px_30px_rgba(201,169,110,0.3)] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {state.uploading ? (
              <span className="flex items-center justify-center gap-2">
                <span className="w-5 h-5 border-2 border-[#0a0a0a]/30 border-t-[#0a0a0a] rounded-full animate-spin" />
                Uploading... {state.progress}%
              </span>
            ) : (
              state.isShow ? "Upload Show" : "Upload Track"
            )}
          </button>
        </div>
      )}
    </div>
  );
}
