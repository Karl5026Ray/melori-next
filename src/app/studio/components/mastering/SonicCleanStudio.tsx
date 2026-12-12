"use client";

// Sonicclean — the Artist Studio's mastering section. It replaced the
// Humanizer on 2026-12-12 at Karl's request.
//
// Three parts: a live mastering engine (load a mix, shape it, meter it,
// normalize to a loudness target, export a tagged WAV), a batch script
// builder for mastering a whole folder on the artist's own computer, and a
// release checklist. Everything runs in the browser with the Web Audio API:
// no audio, tags or checklist data is sent to Melori or anyone else.

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  CONTROL_DEFS,
  DEFAULT_PARAMS,
  PRESETS,
  analyzeBuffer,
  applyParams as applyChainParams,
  buildChain,
  clamp,
  computePeaks,
  downloadBlob,
  encodeWav,
  fmtSigned,
  fmtTime,
  gainToDb,
  makeDemoBuffer,
  renderOffline,
  safeFilename,
  toStereo,
  type ChainNodes,
  type MasterParams,
  type ParamKey,
  type PresetId,
} from "./engine";
import {
  CHECKLIST_ITEMS,
  DEFAULT_BATCH,
  buildBashScript,
  buildChecklistMarkdown,
  buildPythonScript,
  type BatchOptions,
} from "./batchScripts";

type Section = "engine" | "batch" | "checklist";
type View = "wave" | "spec";

interface LiveNodes {
  chain: ChainNodes;
  inputGain: GainNode;
  processedGain: GainNode;
  rawGain: GainNode;
  analyser: AnalyserNode;
  analyserL: AnalyserNode;
  analyserR: AnalyserNode;
}

interface Engine {
  ctx: AudioContext | null;
  nodes: LiveNodes | null;
  buffer: AudioBuffer | null;
  source: AudioBufferSourceNode | null;
  playing: boolean;
  loop: boolean;
  startCtxTime: number;
  startOffset: number;
  pausedOffset: number;
  peaks: Float32Array | null;
  fileEstimate: number | null;
  measuredProcessed: number | null;
  integratedEnergy: number;
  integratedTime: number;
  peakHoldDb: number;
  momentary: number | null;
  lastFrame: number;
  lastMeterText: number;
}

const GOLD = "#c9a96e";
const GOLD_LIGHT = "#f0d99c";
const GOLD_DIM = "#6b5a3a";
const CANVAS_BG = "#0b0b10";

const card = "rounded-2xl border border-white/[0.06] bg-white/[0.03] p-5";
const btn =
  "min-h-[44px] rounded-full border border-white/10 bg-white/[0.04] px-5 py-2 text-sm font-semibold text-white transition hover:border-[#c9a96e]/50 disabled:cursor-not-allowed disabled:opacity-40";
const btnPrimary =
  "min-h-[44px] rounded-full bg-gradient-to-r from-[#c9a96e] to-[#a08050] px-5 py-2 text-sm font-semibold text-[#0a0a0a] transition disabled:cursor-not-allowed disabled:opacity-40";
const input =
  "w-full min-h-[44px] rounded-xl border border-white/10 bg-black/40 px-4 py-2.5 text-sm text-white focus:border-[#c9a96e] focus:outline-none";
const label = "mb-1 block text-xs font-semibold uppercase tracking-wide text-[#888]";
const fine = "text-xs leading-relaxed text-[#777]";

function Seg<T extends string | number>({
  ariaLabel,
  options,
  value,
  onChange,
}: {
  ariaLabel: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <span role="group" aria-label={ariaLabel} className="inline-flex overflow-hidden rounded-full border border-white/10">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`min-h-[44px] px-4 py-2 text-sm font-semibold transition ${
            o.value === value ? "bg-[#c9a96e]/15 text-[#c9a96e]" : "bg-white/[0.02] text-[#888] hover:text-white"
          }`}
        >
          {o.label}
        </button>
      ))}
    </span>
  );
}

function Meter({ title, value, unit, width, hot, note }: { title: string; value: string; unit: string; width?: string; hot?: boolean; note?: string }) {
  return (
    <div className="rounded-xl border border-white/[0.06] bg-black/30 p-4">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-[#888]">{title}</div>
      <div className="my-1 font-mono text-2xl text-[#c9a96e]">
        {value} <small className="text-xs text-[#888]">{unit}</small>
      </div>
      {width !== undefined ? (
        <div className="h-2 overflow-hidden rounded-full border border-white/[0.06] bg-black/60">
          <i
            className={`block h-full transition-[width] duration-75 ${hot ? "bg-gradient-to-r from-[#c9a96e] to-red-500" : "bg-gradient-to-r from-[#6b5a3a] to-[#f0d99c]"}`}
            style={{ width }}
          />
        </div>
      ) : (
        <div className={fine}>{note}</div>
      )}
    </div>
  );
}

const barWidth = (db: number) => clamp(((db + 60) / 60) * 100, 0, 100) + "%";

export default function SonicCleanStudio({ artistName }: { artistName?: string | null }) {
  const [section, setSection] = useState<Section>("engine");

  // ── Engine state ─────────────────────────────────────────────────────────
  const [params, setParams] = useState<MasterParams>(DEFAULT_PARAMS);
  const paramsRef = useRef<MasterParams>(DEFAULT_PARAMS);
  const [target, setTargetState] = useState(-14);
  const targetRef = useRef(-14);
  const [bits, setBits] = useState<16 | 24>(16);
  const [ab, setABState] = useState<"processed" | "raw">("processed");
  const abRef = useRef<"processed" | "raw">("processed");
  const [view, setViewState] = useState<View>("wave");
  const viewRef = useRef<View>("wave");
  const [loop, setLoop] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [hasTrack, setHasTrack] = useState(false);
  const [trackInfo, setTrackInfo] = useState("No track loaded yet. Drop a file or load the demo groove.");
  const [status, setStatus] = useState<ReactNode>(null);
  const [busy, setBusy] = useState<null | "normalize" | "export">(null);
  const [dragOver, setDragOver] = useState(false);
  const [timeText, setTimeText] = useState("0:00 / 0:00");
  const [meterTick, setMeterTick] = useState(0);

  // ── Tags (shared by export and the checklist) ─────────────────────────────
  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState("");
  const [isrc, setIsrc] = useState("");
  const artistTouched = useRef(false);
  useEffect(() => {
    if (!artistTouched.current && artistName) setArtist(artistName);
  }, [artistName]);

  // ── Batch & checklist state ──────────────────────────────────────────────
  const [batch, setBatch] = useState<BatchOptions>(DEFAULT_BATCH);
  const [batchStatus, setBatchStatus] = useState("");
  const [checked, setChecked] = useState<boolean[]>(() => CHECKLIST_ITEMS.map(() => false));
  const [notes, setNotes] = useState("");
  const [checkStatus, setCheckStatus] = useState("");

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const eng = useRef<Engine>({
    ctx: null, nodes: null, buffer: null, source: null,
    playing: false, loop: false, startCtxTime: 0, startOffset: 0, pausedOffset: 0,
    peaks: null, fileEstimate: null, measuredProcessed: null,
    integratedEnergy: 0, integratedTime: 0, peakHoldDb: -Infinity, momentary: null,
    lastFrame: 0, lastMeterText: 0,
  });

  const bumpMeters = useCallback(() => setMeterTick((t) => t + 1), []);

  // ── Audio graph ──────────────────────────────────────────────────────────
  const ensureContext = useCallback((): AudioContext => {
    const e = eng.current;
    if (e.ctx) return e.ctx;
    const AC: typeof AudioContext =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AC();
    const chain = buildChain(ctx, paramsRef.current);
    const inputGain = ctx.createGain();
    const processedGain = ctx.createGain();
    processedGain.gain.value = abRef.current === "processed" ? 1 : 0;
    const rawGain = ctx.createGain();
    rawGain.gain.value = abRef.current === "raw" ? 1 : 0;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.78;

    inputGain.connect(chain.input);
    chain.output.connect(processedGain);
    inputGain.connect(rawGain);
    processedGain.connect(analyser);
    rawGain.connect(analyser);
    analyser.connect(ctx.destination);

    // Per-channel metering analysers, drained into a silent sink so the
    // branch keeps rendering.
    const meterSplit = ctx.createChannelSplitter(2);
    const analyserL = ctx.createAnalyser();
    analyserL.fftSize = 2048;
    const analyserR = ctx.createAnalyser();
    analyserR.fftSize = 2048;
    const silent = ctx.createGain();
    silent.gain.value = 0;
    analyser.connect(meterSplit);
    meterSplit.connect(analyserL, 0);
    meterSplit.connect(analyserR, 1);
    analyserL.connect(silent);
    analyserR.connect(silent);
    silent.connect(ctx.destination);

    e.ctx = ctx;
    e.nodes = { chain: chain.nodes, inputGain, processedGain, rawGain, analyser, analyserL, analyserR };
    return ctx;
  }, []);

  const currentPosition = useCallback(() => {
    const e = eng.current;
    if (!e.buffer) return 0;
    if (!e.playing || !e.ctx) return clamp(e.pausedOffset, 0, e.buffer.duration);
    const elapsed = e.ctx.currentTime - e.startCtxTime + e.startOffset;
    if (e.loop) return elapsed % e.buffer.duration;
    return clamp(elapsed, 0, e.buffer.duration);
  }, []);

  // ── Drawing ──────────────────────────────────────────────────────────────
  const drawView = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = canvas.clientWidth;
    const ch = canvas.clientHeight;
    if (cw && (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr))) {
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
    }
    const w = canvas.width;
    const h = canvas.height;
    const g = canvas.getContext("2d");
    if (!g) return;
    const e = eng.current;
    g.clearRect(0, 0, w, h);
    g.fillStyle = CANVAS_BG;
    g.fillRect(0, 0, w, h);
    g.font = Math.max(13, h * 0.11) + "px system-ui, sans-serif";

    if (viewRef.current === "spec") {
      if (!e.nodes) {
        g.fillStyle = "#777";
        g.textAlign = "center";
        g.fillText("Press play to see the spectrum", w / 2, h / 2 + 5);
        return;
      }
      const data = new Uint8Array(e.nodes.analyser.frequencyBinCount);
      e.nodes.analyser.getByteFrequencyData(data);
      const bars = 72;
      const bw = w / bars;
      for (let b = 0; b < bars; b++) {
        const start = Math.floor(Math.pow(b / bars, 1.8) * data.length * 0.72);
        const end = Math.max(start + 1, Math.floor(Math.pow((b + 1) / bars, 1.8) * data.length * 0.72));
        let m = 0;
        for (let i = start; i < end; i++) m = Math.max(m, data[i]);
        const bh = (m / 255) * (h - 14);
        g.fillStyle = b % 6 === 0 ? GOLD_LIGHT : GOLD;
        g.fillRect(b * bw + 1, h - bh, bw - 2, bh);
      }
      g.fillStyle = "#777";
      g.font = Math.max(11, h * 0.085) + "px system-ui, sans-serif";
      g.textAlign = "left";
      g.fillText("low", 6, 14 * dpr);
      g.textAlign = "right";
      g.fillText("high", w - 6, 14 * dpr);
      return;
    }

    const mid = h / 2;
    g.strokeStyle = "rgba(255,255,255,0.08)";
    g.beginPath();
    g.moveTo(0, mid);
    g.lineTo(w, mid);
    g.stroke();
    if (!e.peaks || !e.buffer) {
      g.fillStyle = "#777";
      g.textAlign = "center";
      g.fillText("Load a track or the demo groove to see its waveform", w / 2, mid + 5);
      return;
    }
    const peaks = e.peaks;
    const posRatio = currentPosition() / e.buffer.duration;
    for (let x = 0; x < w; x++) {
      const idx = Math.floor((x / w) * peaks.length);
      const amp = Math.max(0.012, peaks[idx]) * (h * 0.46);
      g.fillStyle = x / w <= posRatio ? GOLD : GOLD_DIM;
      g.fillRect(x, mid - amp, 1, amp * 2);
    }
    g.fillStyle = "#ffffff";
    g.fillRect(posRatio * w - 1, 0, 2, h);
  }, [currentPosition]);

  // ── Transport ────────────────────────────────────────────────────────────
  const stopSource = useCallback(() => {
    const e = eng.current;
    if (e.source) {
      e.source.onended = null;
      try {
        e.source.stop();
      } catch {
        /* already stopped */
      }
      e.source.disconnect();
      e.source = null;
    }
  }, []);

  const startPlayback = useCallback(
    (offset: number) => {
      const e = eng.current;
      if (!e.buffer) return;
      const ctx = ensureContext();
      void ctx.resume();
      stopSource();
      const src = ctx.createBufferSource();
      src.buffer = e.buffer;
      src.loop = e.loop;
      src.connect(e.nodes!.inputGain);
      src.onended = () => {
        if (e.source === src && e.playing && !e.loop) {
          e.playing = false;
          e.pausedOffset = 0;
          e.source = null;
          setPlaying(false);
          drawView();
        }
      };
      e.source = src;
      e.startOffset = offset % e.buffer.duration;
      e.startCtxTime = ctx.currentTime;
      src.start(0, e.startOffset);
      e.playing = true;
      setPlaying(true);
    },
    [drawView, ensureContext, stopSource],
  );

  const stopPlayback = useCallback(
    (silent?: boolean) => {
      const e = eng.current;
      e.pausedOffset = 0;
      e.playing = false;
      stopSource();
      setPlaying(false);
      if (!silent) drawView();
    },
    [drawView, stopSource],
  );

  const togglePlay = () => {
    const e = eng.current;
    if (!e.buffer) return;
    if (e.playing) {
      e.pausedOffset = currentPosition();
      e.playing = false;
      stopSource();
      setPlaying(false);
    } else {
      startPlayback(e.pausedOffset >= e.buffer.duration - 0.05 ? 0 : e.pausedOffset);
    }
  };

  const toggleLoop = () => {
    const e = eng.current;
    e.loop = !e.loop;
    setLoop(e.loop);
    if (e.source) e.source.loop = e.loop;
  };

  // A/B with clickless gain ramps.
  const setAB = useCallback((mode: "processed" | "raw") => {
    abRef.current = mode;
    setABState(mode);
    const e = eng.current;
    if (e.ctx && e.nodes) {
      const t = e.ctx.currentTime;
      e.nodes.processedGain.gain.setTargetAtTime(mode === "processed" ? 1 : 0, t, 0.03);
      e.nodes.rawGain.gain.setTargetAtTime(mode === "raw" ? 1 : 0, t, 0.03);
    }
  }, []);

  const setView = (v: View) => {
    viewRef.current = v;
    setViewState(v);
    drawView();
  };

  const seek = (clientX: number) => {
    const e = eng.current;
    const canvas = canvasRef.current;
    if (!e.buffer || !canvas || viewRef.current !== "wave") return;
    const rect = canvas.getBoundingClientRect();
    const pos = clamp((clientX - rect.left) / rect.width, 0, 1) * e.buffer.duration;
    if (e.playing) startPlayback(pos);
    else {
      e.pausedOffset = pos;
      drawView();
    }
  };

  // ── Params ───────────────────────────────────────────────────────────────
  const commitParams = useCallback((next: MasterParams) => {
    paramsRef.current = next;
    setParams(next);
    const e = eng.current;
    if (e.ctx && e.nodes) applyChainParams(e.ctx, e.nodes.chain, next);
  }, []);

  const setParam = (key: ParamKey, value: number) => {
    eng.current.measuredProcessed = null;
    commitParams({ ...paramsRef.current, [key]: value });
  };

  const setTarget = (value: number) => {
    targetRef.current = value;
    setTargetState(value);
  };

  const loadPreset = (id: PresetId) => {
    const preset = PRESETS[id];
    eng.current.measuredProcessed = null;
    commitParams({ ...preset.p });
    setTarget(preset.target);
    setStatus(
      <>
        <strong className="text-[#c9a96e]">{preset.label}</strong> preset loaded. Hit{" "}
        <strong className="text-[#c9a96e]">Normalize to target</strong> to land the loudness exactly.
      </>,
    );
  };

  // ── Loading ──────────────────────────────────────────────────────────────
  const resetIntegrated = useCallback(() => {
    const e = eng.current;
    e.integratedEnergy = 0;
    e.integratedTime = 0;
    e.peakHoldDb = -Infinity;
    e.momentary = null;
  }, []);

  const setBuffer = useCallback(
    (buffer: AudioBuffer, name: string, titleGuess: string) => {
      stopPlayback(true);
      const e = eng.current;
      e.buffer = buffer;
      e.peaks = computePeaks(buffer, 900);
      const analysis = analyzeBuffer(buffer);
      e.fileEstimate = analysis.lufsEst;
      e.measuredProcessed = null;
      resetIntegrated();
      setTrackInfo(
        `${name} · ${fmtTime(buffer.duration)} · ${buffer.sampleRate} Hz · raw estimate ${analysis.lufsEst.toFixed(1)} LUFS, peak ${analysis.peakDb.toFixed(1)} dB`,
      );
      if (titleGuess) setTitle(titleGuess);
      setHasTrack(true);
      drawView();
      bumpMeters();
    },
    [bumpMeters, drawView, resetIntegrated, stopPlayback],
  );

  const loadFile = async (file: File | undefined) => {
    if (!file) return;
    const ctx = ensureContext();
    setStatus(<>Decoding <strong className="text-[#c9a96e]">{file.name}</strong>…</>);
    try {
      const raw = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(raw);
      const guess = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
      setBuffer(toStereo(ctx, decoded), file.name, guess);
      setStatus(
        <>
          Loaded <strong className="text-[#c9a96e]">{file.name}</strong>. Press play, flip Processed and Raw to compare, then normalize and export.
        </>,
      );
    } catch {
      setStatus(
        "Could not decode that file in this browser. WAV, MP3, FLAC, OGG and M4A usually work, but support varies by browser, so try a WAV if this one refuses.",
      );
    }
  };

  const loadDemo = () => {
    const ctx = ensureContext();
    setBuffer(makeDemoBuffer(ctx), "Demo groove (synthesized, 16 s loop)", "Demo Groove");
    setStatus("Demo groove loaded: a synthesized Am–F–C–G loop with headroom to master into. Press play and try the presets.");
  };

  // ── Meters ───────────────────────────────────────────────────────────────
  const integratedEstimate = (): number | null => {
    const e = eng.current;
    if (e.integratedTime > 0.5) {
      return -0.691 + 10 * Math.log10(Math.max(e.integratedEnergy / e.integratedTime, 1e-12));
    }
    if (e.measuredProcessed !== null) return e.measuredProcessed;
    if (e.fileEstimate !== null) return e.fileEstimate + params.makeup;
    return null;
  };

  // Animation loop: playhead, meters and spectrum while playing.
  useEffect(() => {
    const meterL = new Float32Array(2048);
    const meterR = new Float32Array(2048);
    let raf = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const e = eng.current;
      const dt = e.lastFrame ? Math.min(0.1, (now - e.lastFrame) / 1000) : 0;
      e.lastFrame = now;
      if (!e.playing || !e.nodes) return;
      e.nodes.analyserL.getFloatTimeDomainData(meterL);
      e.nodes.analyserR.getFloatTimeDomainData(meterR);
      let sumL = 0, sumR = 0, peak = 0;
      for (let i = 0; i < meterL.length; i++) {
        sumL += meterL[i] * meterL[i];
        sumR += meterR[i] * meterR[i];
        peak = Math.max(peak, Math.abs(meterL[i]), Math.abs(meterR[i]));
      }
      const energy = sumL / meterL.length + sumR / meterR.length;
      const momentary = -0.691 + 10 * Math.log10(Math.max(energy, 1e-12));
      e.momentary = momentary;
      if (momentary > -70 && dt > 0) {
        e.integratedEnergy += energy * dt;
        e.integratedTime += dt;
      }
      const peakDb = gainToDb(peak);
      if (peakDb > e.peakHoldDb) e.peakHoldDb = peakDb;
      drawView();
      if (now - e.lastMeterText > 120) {
        e.lastMeterText = now;
        setTimeText(fmtTime(currentPosition()) + " / " + fmtTime(e.buffer ? e.buffer.duration : 0));
        bumpMeters();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [bumpMeters, currentPosition, drawView]);

  // Keep the time readout right when paused, seeking or loading.
  useEffect(() => {
    if (!playing) {
      const e = eng.current;
      setTimeText(fmtTime(currentPosition()) + " / " + fmtTime(e.buffer ? e.buffer.duration : 0));
    }
  }, [playing, meterTick, currentPosition, hasTrack]);

  // Redraw on resize and when switching back to the engine.
  useEffect(() => {
    const onResize = () => drawView();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [drawView]);
  useEffect(() => {
    if (section === "engine") drawView();
  }, [section, drawView]);

  // Tear the audio down when the artist leaves the tab.
  useEffect(() => {
    const e = eng.current;
    return () => {
      if (e.source) {
        e.source.onended = null;
        try {
          e.source.stop();
        } catch {
          /* already stopped */
        }
      }
      e.source = null;
      e.playing = false;
      if (e.ctx) void e.ctx.close();
      e.ctx = null;
      e.nodes = null;
    };
  }, []);

  // ── Normalize & export ───────────────────────────────────────────────────
  const normalize = async () => {
    const e = eng.current;
    if (!e.buffer) return;
    setBusy("normalize");
    setStatus("Rendering the chain offline to measure it…");
    try {
      // The limiter makes gain non-linear near the ceiling, so one guess can
      // miss. Adjust makeup, re-render and re-measure (up to 4 passes) and
      // report the loudness the final render actually measured.
      const target = targetRef.current;
      let p = paramsRef.current;
      let measured = analyzeBuffer(await renderOffline(e.buffer, p));
      const first = measured;
      let capped = false;
      for (let pass = 0; pass < 4 && Math.abs(target - measured.lufsEst) > 0.2; pass++) {
        const wanted = p.makeup + (target - measured.lufsEst);
        const next = Math.round(clamp(wanted, -12, 18) * 10) / 10;
        capped = Math.abs(next - wanted) > 0.05;
        if (next === p.makeup) break;
        p = { ...p, makeup: next };
        measured = analyzeBuffer(await renderOffline(e.buffer, p));
        if (capped) break;
      }
      commitParams(p);
      e.measuredProcessed = measured.lufsEst;
      setAB("processed"); // hear (and meter) the normalized result
      resetIntegrated();
      bumpMeters();
      const off = Math.abs(target - measured.lufsEst) > 0.5;
      setStatus(
        <>
          Started at <strong className="text-[#c9a96e]">{first.lufsEst.toFixed(1)} LUFS (est.)</strong>. Makeup set to{" "}
          <strong className="text-[#c9a96e]">{fmtSigned(p.makeup, 1)} dB</strong>; the render now measures{" "}
          <strong className="text-[#c9a96e]">{measured.lufsEst.toFixed(1)} LUFS</strong>, peak {measured.peakDb.toFixed(1)} dB, with
          the limiter holding the {p.ceiling.toFixed(1)} dBTP ceiling.
          {off
            ? capped
              ? " Makeup hit its range limit, so it can't reach the target."
              : " The limiter is holding it short of the target, so this is as close as the ceiling allows."
            : " Press play to confirm by ear."}
        </>,
      );
    } catch {
      setStatus("Normalize render failed in this browser. You can still set makeup gain by hand using the distance readout.");
    } finally {
      setBusy(null);
    }
  };

  const exportWav = async () => {
    const e = eng.current;
    if (!e.buffer) return;
    setBusy("export");
    setStatus("Rendering the processed chain for export…");
    try {
      const rendered = await renderOffline(e.buffer, paramsRef.current);
      const tTitle = title.trim();
      const tArtist = artist.trim();
      const tIsrc = isrc.trim().toUpperCase();
      const wav = encodeWav(rendered, bits, { title: tTitle, artist: tArtist, isrc: tIsrc });
      const filename = safeFilename(tTitle, "master") + ".wav";
      downloadBlob(new Blob([wav], { type: "audio/wav" }), filename);
      const measured = analyzeBuffer(rendered);
      setStatus(
        <>
          Exported <strong className="text-[#c9a96e]">{filename}</strong> ({bits}-bit, {measured.lufsEst.toFixed(1)} LUFS est., peak{" "}
          {measured.peakDb.toFixed(1)} dB) with title, artist and ISRC tags embedded{tIsrc ? `, ISRC ${tIsrc}` : ""}.
        </>,
      );
    } catch {
      setStatus("Export render failed in this browser. Try a shorter file, or use the batch scripts for this track.");
    } finally {
      setBusy(null);
    }
  };

  // ── Batch helpers ────────────────────────────────────────────────────────
  const pyScript = buildPythonScript(batch);
  const shScript = buildBashScript(batch);
  const copyText = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setBatchStatus(`${what} copied to the clipboard.`);
    } catch {
      setBatchStatus("Clipboard was blocked here. Select the script text and copy it, or use the download button.");
    }
  };

  // ── Derived meter values ─────────────────────────────────────────────────
  void meterTick; // re-render trigger for the values below
  const e = eng.current;
  const integrated = integratedEstimate();
  const distance = integrated === null ? null : target - integrated;
  const distanceNote =
    distance === null
      ? "Load a track to measure."
      : Math.abs(distance) <= 0.5
        ? `On target (${target} LUFS).`
        : distance > 0
          ? `That far under ${target} LUFS. Normalize or add makeup.`
          : `That far over ${target} LUFS. Pull makeup back.`;
  const doneCount = checked.filter(Boolean).length;

  const sections: { id: Section; label: string }[] = [
    { id: "engine", label: "Mastering engine" },
    { id: "batch", label: "Batch scripts" },
    { id: "checklist", label: "Release checklist" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white">Sonicclean</h2>
        <p className="mt-1 max-w-2xl text-sm text-[#888]">
          Master a mix, check it against a loudness target, and export a tagged WAV. Everything runs on your device, so
          your audio never leaves it.
        </p>
      </div>

      <div role="tablist" aria-label="Sonicclean sections" className="flex flex-wrap gap-2">
        {sections.map((s) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={section === s.id}
            onClick={() => setSection(s.id)}
            className={`min-h-[44px] rounded-full border px-5 py-2 text-sm font-semibold transition ${
              section === s.id
                ? "border-[#c9a96e]/60 bg-[#c9a96e]/15 text-[#c9a96e]"
                : "border-white/10 bg-white/[0.03] text-[#888] hover:text-white"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* ═══════════════ Mastering engine ═══════════════ */}
      <div hidden={section !== "engine"} className="space-y-5">
        <div className={card}>
          <div
            onDragEnter={(ev) => {
              ev.preventDefault();
              setDragOver(true);
            }}
            onDragOver={(ev) => {
              ev.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={(ev) => {
              ev.preventDefault();
              setDragOver(false);
            }}
            onDrop={(ev) => {
              ev.preventDefault();
              setDragOver(false);
              void loadFile(ev.dataTransfer?.files?.[0]);
            }}
            className={`rounded-2xl border-2 border-dashed p-6 text-center transition ${
              dragOver ? "border-[#c9a96e] bg-[#c9a96e]/10" : "border-[#c9a96e]/30 bg-[#c9a96e]/[0.03]"
            }`}
          >
            <p className="text-base font-semibold text-white">Drag and drop a track here</p>
            <p className="mt-1 text-sm text-[#888]">WAV · MP3 · FLAC · OGG · M4A, decoded in your browser</p>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              <button type="button" className={btnPrimary} onClick={() => fileInputRef.current?.click()}>
                Browse for a file
              </button>
              <button type="button" className={btn} onClick={loadDemo}>
                Load demo groove
              </button>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,.wav,.mp3,.flac,.ogg,.m4a"
              hidden
              onChange={(ev) => {
                void loadFile(ev.target.files?.[0]);
                ev.target.value = "";
              }}
            />
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button type="button" className={btnPrimary} onClick={togglePlay} disabled={!hasTrack}>
              {playing ? "❚❚ Pause" : "▶ Play"}
            </button>
            <button type="button" className={btn} onClick={() => stopPlayback(false)} disabled={!hasTrack}>
              ■ Stop
            </button>
            <button
              type="button"
              aria-pressed={loop}
              onClick={toggleLoop}
              className={`${btn} ${loop ? "border-[#c9a96e]/60 text-[#c9a96e]" : ""}`}
            >
              Loop
            </button>
            <span className="min-w-[9.5ch] font-mono text-[#c9a96e]">{timeText}</span>
            <Seg
              ariaLabel="A/B compare"
              value={ab}
              onChange={setAB}
              options={[
                { value: "processed", label: "Processed" },
                { value: "raw", label: "Raw" },
              ]}
            />
            <Seg
              ariaLabel="Display"
              value={view}
              onChange={setView}
              options={[
                { value: "wave", label: "Waveform" },
                { value: "spec", label: "Spectrum" },
              ]}
            />
          </div>
          <p className="mt-3 break-words text-sm text-[#888]">{trackInfo}</p>
          <canvas
            ref={canvasRef}
            onClick={(ev) => seek(ev.clientX)}
            aria-label="Waveform display. Click to jump to that point when a track is loaded."
            className="mt-3 block h-[150px] w-full cursor-pointer rounded-xl border border-white/[0.06] bg-[#0b0b10]"
          />
          <p className={`${fine} mt-2`}>
            Click the waveform to jump to that point. Processed and Raw switch without clicks, so you can flip between them
            while it plays.
          </p>
          <p role="status" aria-live="polite" className="mt-2 min-h-[1.4em] text-sm text-[#aaa]">
            {status}
          </p>
        </div>

        <div aria-label="Signal chain" className="flex flex-wrap items-center gap-1.5 text-xs text-[#888]">
          {["High-pass 24 Hz", "Glue compressor", "Tube saturation", "Air shelf 12 kHz", "Mid/Side width", "Makeup gain", "Limiter"].map(
            (step, i, all) => (
              <span key={step} className="flex items-center gap-1.5">
                <span className="whitespace-nowrap rounded-full border border-white/10 bg-white/[0.03] px-3 py-1">{step}</span>
                {i < all.length - 1 && <span className="text-[#c9a96e]">→</span>}
              </span>
            ),
          )}
        </div>

        <div className={card}>
          <h3 className="mb-3 text-base font-semibold text-[#c9a96e]">Presets</h3>
          <div className="mb-4 flex flex-wrap gap-2">
            {(Object.keys(PRESETS) as PresetId[]).map((id) => (
              <button key={id} type="button" className={btn} onClick={() => loadPreset(id)}>
                {PRESETS[id].label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {CONTROL_DEFS.map((def) => {
              const id = `sc-${def.key}`;
              return (
                <div key={def.key} className="rounded-xl border border-white/[0.06] bg-black/30 p-4">
                  <label htmlFor={id} className="flex justify-between gap-2 text-sm font-semibold text-white">
                    <span>{def.label}</span>
                    <span className="whitespace-nowrap font-mono text-[#c9a96e]">{def.fmt(params[def.key])}</span>
                  </label>
                  <input
                    id={id}
                    type="range"
                    min={def.min}
                    max={def.max}
                    step={def.step}
                    value={params[def.key]}
                    aria-label={`${def.label} in ${def.unit}`}
                    onChange={(ev) => setParam(def.key, parseFloat(ev.target.value))}
                    className="mt-2 w-full accent-[#c9a96e]"
                  />
                  <div className="mt-1 text-xs text-[#666]">{def.hint}</div>
                </div>
              );
            })}
          </div>
          <p className={`${fine} mt-3`}>
            Width above 100% widens the stereo image. Sub-bass stays centered (the side signal is high-passed at 120 Hz), so
            the low end stays solid on every system.
          </p>
        </div>

        <div className={card}>
          <h3 className="mb-3 text-base font-semibold text-[#c9a96e]">Loudness</h3>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Meter
              title="Momentary (est.)"
              value={e.momentary === null ? "—" : e.momentary.toFixed(1)}
              unit="LUFS"
              width={e.momentary === null ? "0%" : barWidth(e.momentary)}
            />
            <Meter
              title="Integrated (est.)"
              value={integrated === null ? "—" : integrated.toFixed(1)}
              unit="LUFS"
              width={integrated === null ? "0%" : barWidth(integrated)}
            />
            <Meter
              title="Peak (est.)"
              value={isFinite(e.peakHoldDb) ? e.peakHoldDb.toFixed(1) : "—"}
              unit="dB"
              width={isFinite(e.peakHoldDb) ? barWidth(e.peakHoldDb) : "0%"}
              hot={e.peakHoldDb > params.ceiling + 0.1}
            />
            <Meter title="Distance to target" value={distance === null ? "—" : fmtSigned(distance, 1)} unit="dB" note={distanceNote} />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Seg
              ariaLabel="Loudness target"
              value={target}
              onChange={setTarget}
              options={[
                { value: -14, label: "−14 LUFS · streaming" },
                { value: -12, label: "−12 LUFS" },
                { value: -9, label: "−9 LUFS · loud" },
              ]}
            />
            <button type="button" className={btnPrimary} onClick={normalize} disabled={!hasTrack || busy !== null}>
              {busy === "normalize" ? "Measuring…" : "Normalize to target"}
            </button>
            <button
              type="button"
              className={btn}
              onClick={() => {
                resetIntegrated();
                bumpMeters();
              }}
            >
              Reset integrated
            </button>
          </div>
          <p className={`${fine} mt-3`}>
            Loudness here is an RMS-based estimate (close to LUFS, not a certified BS.1770 meter). Normalize to target
            renders the chain offline, measures it, and sets makeup gain so the estimate lands on target while the limiter
            holds your ceiling.
          </p>
        </div>

        <div className={card}>
          <h3 className="mb-3 text-base font-semibold text-[#c9a96e]">Export WAV</h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div>
              <label htmlFor="sc-title" className={label}>Title</label>
              <input id="sc-title" className={input} value={title} onChange={(ev) => setTitle(ev.target.value)} placeholder="Track title" autoComplete="off" />
            </div>
            <div>
              <label htmlFor="sc-artist" className={label}>Artist</label>
              <input
                id="sc-artist"
                className={input}
                value={artist}
                onChange={(ev) => {
                  artistTouched.current = true;
                  setArtist(ev.target.value);
                }}
                autoComplete="off"
              />
            </div>
            <div>
              <label htmlFor="sc-isrc" className={label}>ISRC</label>
              <input id="sc-isrc" className={input} value={isrc} onChange={(ev) => setIsrc(ev.target.value)} placeholder="e.g. QT8CJ2692541" autoComplete="off" spellCheck={false} />
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Seg
              ariaLabel="Bit depth"
              value={bits}
              onChange={setBits}
              options={[
                { value: 16, label: "16-bit" },
                { value: 24, label: "24-bit" },
              ]}
            />
            <button type="button" className={btnPrimary} onClick={exportWav} disabled={!hasTrack || busy !== null}>
              {busy === "export" ? "Rendering…" : "Render & download WAV"}
            </button>
          </div>
          <p className={`${fine} mt-3`}>
            The export always renders the processed chain (even while you listen to Raw) and embeds the title, artist and
            ISRC as tags in the WAV. The filename comes from the title. 16-bit exports get TPDF dither.
          </p>
        </div>
      </div>

      {/* ═══════════════ Batch scripts ═══════════════ */}
      <div hidden={section !== "batch"} className="space-y-5">
        <p className="max-w-2xl text-sm text-[#888]">
          Build a script that loudness-normalizes a whole folder of tracks on your computer. Tags from each source file
          (title, artist, ISRC, artwork references) are carried into the output.
        </p>
        <div className={card}>
          <h3 className="mb-3 text-base font-semibold text-[#c9a96e]">Settings</h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div>
              <label htmlFor="sc-bTarget" className={label}>Target loudness</label>
              <select id="sc-bTarget" className={input} value={batch.target} onChange={(ev) => setBatch({ ...batch, target: parseFloat(ev.target.value) })}>
                <option value={-14}>−14 LUFS (streaming)</option>
                <option value={-12}>−12 LUFS</option>
                <option value={-9}>−9 LUFS (loud)</option>
                <option value={-16}>−16 LUFS (podcast / quiet)</option>
              </select>
            </div>
            <div>
              <label htmlFor="sc-bCeiling" className={label}>Peak ceiling</label>
              <select id="sc-bCeiling" className={input} value={batch.ceiling} onChange={(ev) => setBatch({ ...batch, ceiling: parseFloat(ev.target.value) })}>
                <option value={-1.0}>−1.0 dBTP</option>
                <option value={-1.5}>−1.5 dBTP</option>
                <option value={-0.5}>−0.5 dBTP</option>
                <option value={-2.0}>−2.0 dBTP</option>
              </select>
            </div>
            <div>
              <label htmlFor="sc-bFormat" className={label}>Output format</label>
              <select id="sc-bFormat" className={input} value={batch.format} onChange={(ev) => setBatch({ ...batch, format: ev.target.value as BatchOptions["format"] })}>
                <option value="wav">WAV (24-bit PCM)</option>
                <option value="flac">FLAC</option>
                <option value="mp3">MP3 (320 kbps)</option>
              </select>
            </div>
            <div>
              <label htmlFor="sc-bIn" className={label}>Input folder</label>
              <input id="sc-bIn" className={input} value={batch.inputDir} onChange={(ev) => setBatch({ ...batch, inputDir: ev.target.value })} autoComplete="off" spellCheck={false} />
            </div>
            <div>
              <label htmlFor="sc-bOut" className={label}>Output folder</label>
              <input id="sc-bOut" className={input} value={batch.outputDir} onChange={(ev) => setBatch({ ...batch, outputDir: ev.target.value })} autoComplete="off" spellCheck={false} />
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            {([
              ["highpass", "High-pass at 24 Hz"],
              ["air", "Air shelf +1.2 dB at 12 kHz"],
            ] as const).map(([key, text]) => (
              <label key={key} className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-4 py-2 text-sm font-semibold">
                <input type="checkbox" className="h-5 w-5 accent-[#c9a96e]" checked={batch[key]} onChange={(ev) => setBatch({ ...batch, [key]: ev.target.checked })} />
                {text}
              </label>
            ))}
          </div>
          <p className={`${fine} mt-3`}>
            The Python version measures each file with pyloudnorm (true BS.1770 integrated loudness), applies exact gain,
            and only pulls gain back if the peak would pass your ceiling. The Bash version uses FFmpeg&apos;s loudnorm
            filter in one pass: quicker to run, a little less exact.
          </p>
        </div>

        {([
          { name: "Python script", sub: "pyloudnorm + soundfile + FFmpeg", text: pyScript, file: "batch_master.py", type: "text/x-python",
            help: <>One-time setup: <code>pip install pyloudnorm soundfile</code> and FFmpeg on your PATH. Then run <code>python3 batch_master.py</code> (add <code>--input</code> / <code>--output</code> to override the folders).</> },
          { name: "Bash script", sub: "FFmpeg only", text: shScript, file: "batch_master.sh", type: "text/x-shellscript",
            help: <>Save as <code>batch_master.sh</code>, then run <code>chmod +x batch_master.sh &amp;&amp; ./batch_master.sh</code>. Needs only FFmpeg.</> },
        ]).map((s) => (
          <div key={s.file} className={card}>
            <h3 className="mb-3 text-base font-semibold text-[#c9a96e]">
              {s.name} <span className="text-xs font-normal text-[#777]">({s.sub})</span>
            </h3>
            <textarea
              readOnly
              spellCheck={false}
              value={s.text}
              aria-label={`Generated ${s.name}`}
              className="min-h-[340px] w-full whitespace-pre rounded-xl border border-white/10 bg-black/40 p-3 font-mono text-xs leading-relaxed text-white"
            />
            <div className="mt-3 flex flex-wrap gap-3">
              <button type="button" className={btnPrimary} onClick={() => copyText(s.text, s.name)}>
                Copy {s.name}
              </button>
              <button type="button" className={btn} onClick={() => downloadBlob(new Blob([s.text], { type: s.type }), s.file)}>
                Download {s.file.slice(s.file.lastIndexOf("."))}
              </button>
            </div>
            <p className={`${fine} mt-3`}>{s.help}</p>
          </div>
        ))}
        <p role="status" aria-live="polite" className="min-h-[1.4em] text-sm text-[#aaa]">{batchStatus}</p>
      </div>

      {/* ═══════════════ Release checklist ═══════════════ */}
      <div hidden={section !== "checklist"} className="space-y-5">
        <p className="max-w-2xl text-sm text-[#888]">
          Run through this before anything goes to the distributor. Ticks stay while this page is open. Download the
          checklist to keep a copy with the release.
        </p>
        <div className={card}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong>
              {doneCount} of {CHECKLIST_ITEMS.length} done{doneCount === CHECKLIST_ITEMS.length ? ", ready to release." : ""}
            </strong>
          </div>
          <div aria-hidden className="my-3 h-2.5 overflow-hidden rounded-full border border-white/[0.06] bg-black/60">
            <i className="block h-full bg-gradient-to-r from-[#6b5a3a] to-[#f0d99c] transition-[width]" style={{ width: (doneCount / CHECKLIST_ITEMS.length) * 100 + "%" }} />
          </div>
          <div className="grid gap-2">
            {CHECKLIST_ITEMS.map((item, i) => (
              <label key={item} className="flex min-h-[48px] cursor-pointer items-start gap-3 rounded-xl border border-white/[0.06] bg-black/30 px-4 py-3">
                <input
                  type="checkbox"
                  className="mt-0.5 h-5 w-5 flex-none accent-[#c9a96e]"
                  checked={checked[i]}
                  onChange={(ev) => setChecked((prev) => prev.map((v, j) => (j === i ? ev.target.checked : v)))}
                />
                <span className={checked[i] ? "text-[#777] line-through" : "text-white"}>{item}</span>
              </label>
            ))}
          </div>
          <div className="mt-4">
            <label htmlFor="sc-notes" className={label}>Release notes</label>
            <textarea
              id="sc-notes"
              rows={4}
              value={notes}
              onChange={(ev) => setNotes(ev.target.value)}
              placeholder="Distributor, release date and timezone, ISRCs, anything future-you needs to know…"
              className={`${input} resize-y`}
            />
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              className={btnPrimary}
              onClick={() => {
                const md = buildChecklistMarkdown({
                  title: title.trim(),
                  artist: artist.trim(),
                  isrc: isrc.trim().toUpperCase(),
                  notes: notes.trim(),
                  checked,
                  date: new Date().toLocaleDateString(),
                });
                downloadBlob(new Blob([md], { type: "text/markdown" }), safeFilename(title, "release") + "-checklist.md");
                setCheckStatus("Checklist downloaded. Keep it with the release files.");
              }}
            >
              Download checklist (.md)
            </button>
            <button
              type="button"
              className={btn}
              onClick={() => {
                setChecked(CHECKLIST_ITEMS.map(() => false));
                setCheckStatus("Ticks reset for the next release.");
              }}
            >
              Reset ticks
            </button>
          </div>
          <p role="status" aria-live="polite" className="mt-2 min-h-[1.4em] text-sm text-[#aaa]">{checkStatus}</p>
        </div>
      </div>

      <p className={fine}>
        Exports carry the title, artist and ISRC entered above. Loudness readouts are estimates, so confirm final masters
        with a certified meter if a distributor asks for exact numbers.
      </p>
    </div>
  );
}

