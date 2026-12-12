// SONICCLEAN mastering engine — the DSP half of the Studio's mastering tab.
//
// Ported from Karl's standalone "SONICCLEAN Mastering Studio" page
// (2026-12-12). Everything here runs in the artist's browser with the Web
// Audio API: audio is decoded, processed, measured and encoded on the device.
// Nothing in this module talks to a server, so a track never leaves the
// artist's machine until they choose to upload the exported WAV themselves.
//
// Kept free of React so the chain, the meters and the WAV encoder can be
// unit-tested in Node (scripts/sonicclean.test.ts).

export const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));
export const dbToGain = (db: number) => Math.pow(10, db / 20);
export const gainToDb = (g: number) => 20 * Math.log10(Math.max(g, 1e-9));
export const fmtTime = (s: number) => {
  const t = Math.max(0, Math.floor(s || 0));
  return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
};
export const fmtSigned = (v: number, d: number) =>
  (v > 0 ? "+" : "") + v.toFixed(d);

export interface MasterParams {
  threshold: number;
  ratio: number;
  attack: number;
  release: number;
  drive: number;
  air: number;
  width: number;
  makeup: number;
  ceiling: number;
}
export type ParamKey = keyof MasterParams;

export const DEFAULT_PARAMS: MasterParams = {
  threshold: -16,
  ratio: 2.5,
  attack: 20,
  release: 180,
  drive: 18,
  air: 1.2,
  width: 108,
  makeup: 2,
  ceiling: -1.0,
};

export interface ControlDef {
  key: ParamKey;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  hint: string;
  fmt: (v: number) => string;
}

export const CONTROL_DEFS: ControlDef[] = [
  { key: "threshold", label: "Glue threshold", unit: "dB", min: -30, max: -6, step: 0.5, hint: "Lower = more compression", fmt: (v) => v.toFixed(1) + " dB" },
  { key: "ratio", label: "Glue ratio", unit: ":1", min: 1, max: 6, step: 0.1, hint: "2–3:1 is classic bus glue", fmt: (v) => v.toFixed(1) + " : 1" },
  { key: "attack", label: "Attack", unit: "ms", min: 1, max: 100, step: 1, hint: "Slower keeps transients punchy", fmt: (v) => Math.round(v) + " ms" },
  { key: "release", label: "Release", unit: "ms", min: 50, max: 500, step: 5, hint: "Match it to the groove", fmt: (v) => Math.round(v) + " ms" },
  { key: "drive", label: "Tube drive", unit: "%", min: 0, max: 60, step: 1, hint: "Harmonic warmth, not distortion", fmt: (v) => Math.round(v) + " %" },
  { key: "air", label: "Air shelf (12 kHz)", unit: "dB", min: -3, max: 6, step: 0.1, hint: "Top-end sheen", fmt: (v) => fmtSigned(v, 1) + " dB" },
  { key: "width", label: "Stereo width", unit: "%", min: 50, max: 160, step: 1, hint: "100% = original image", fmt: (v) => Math.round(v) + " %" },
  { key: "makeup", label: "Makeup gain", unit: "dB", min: -12, max: 18, step: 0.1, hint: "Into the limiter", fmt: (v) => fmtSigned(v, 1) + " dB" },
  { key: "ceiling", label: "Limiter ceiling", unit: "dBTP", min: -3, max: -0.3, step: 0.1, hint: "−1.0 dBTP suits streaming", fmt: (v) => v.toFixed(1) + " dBTP" },
];

export type PresetId = "streaming" | "loud" | "gentle" | "wide";
export const PRESETS: Record<PresetId, { label: string; target: number; p: MasterParams }> = {
  streaming: { label: "Streaming −14", target: -14, p: { threshold: -16, ratio: 2.5, attack: 20, release: 180, drive: 18, air: 1.2, width: 108, makeup: 2, ceiling: -1.0 } },
  loud: { label: "Loud −12", target: -12, p: { threshold: -18, ratio: 3.0, attack: 10, release: 150, drive: 24, air: 1.5, width: 112, makeup: 4, ceiling: -1.0 } },
  gentle: { label: "Gentle Glue", target: -14, p: { threshold: -14, ratio: 1.8, attack: 30, release: 250, drive: 10, air: 0.6, width: 102, makeup: 1, ceiling: -1.5 } },
  wide: { label: "Wide & Warm", target: -14, p: { threshold: -16, ratio: 2.2, attack: 25, release: 200, drive: 28, air: 2.0, width: 128, makeup: 2, ceiling: -1.0 } },
};

/* ── Curves ─────────────────────────────────────────────────────────────── */

export function saturationCurve(drivePct: number): Float32Array<ArrayBuffer> {
  const n = 1024;
  const curve = new Float32Array(n);
  if (drivePct <= 0.01) {
    for (let i = 0; i < n; i++) curve[i] = (i / (n - 1)) * 2 - 1;
    return curve;
  }
  const k = 1 + drivePct / 12;
  const norm = Math.tanh(k);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(k * x) / norm;
  }
  return curve;
}

/** Output trim so drive adds harmonics without a big level jump. */
export function saturationTrim(drivePct: number): number {
  if (drivePct <= 0.01) return 1;
  const k = 1 + drivePct / 12;
  return Math.pow(Math.tanh(k) / k, 0.75);
}

/** Final soft ceiling: sample peak can never pass the chosen ceiling. */
export function ceilingCurve(ceilingDb: number): Float32Array<ArrayBuffer> {
  const n = 1024;
  const curve = new Float32Array(n);
  const c = dbToGain(ceilingDb);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = c * Math.tanh(x / c);
  }
  return curve;
}

/* ── Chain ──────────────────────────────────────────────────────────────── */

export interface ChainNodes {
  hp: BiquadFilterNode;
  comp: DynamicsCompressorNode;
  sat: WaveShaperNode;
  satTrim: GainNode;
  air: BiquadFilterNode;
  sideWidth: GainNode;
  makeup: GainNode;
  limiter: DynamicsCompressorNode;
  ceilingClip: WaveShaperNode;
}

/**
 * High-pass 24 Hz → glue compressor → tube saturation → air shelf →
 * mid/side width → makeup → limiter → soft ceiling. Works in a live
 * AudioContext and an OfflineAudioContext alike.
 */
export function buildChain(ctx: BaseAudioContext, p: MasterParams) {
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 24;
  hp.Q.value = 0.707;

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = p.threshold;
  comp.ratio.value = p.ratio;
  comp.attack.value = p.attack / 1000;
  comp.release.value = p.release / 1000;
  comp.knee.value = 6;

  const sat = ctx.createWaveShaper();
  sat.curve = saturationCurve(p.drive);
  sat.oversample = "2x";
  const satTrim = ctx.createGain();
  satTrim.gain.value = saturationTrim(p.drive);

  const air = ctx.createBiquadFilter();
  air.type = "highshelf";
  air.frequency.value = 12000;
  air.gain.value = p.air;

  // Mid/Side widener. Side is high-passed at 120 Hz so sub-bass stays centered.
  const splitter = ctx.createChannelSplitter(2);
  const merger = ctx.createChannelMerger(2);
  const mid = ctx.createGain();
  const sideSum = ctx.createGain();
  const sideHp = ctx.createBiquadFilter();
  sideHp.type = "highpass";
  sideHp.frequency.value = 120;
  sideHp.Q.value = 0.707;
  const sideWidth = ctx.createGain();
  sideWidth.gain.value = p.width / 100;
  const g = (v: number) => {
    const n = ctx.createGain();
    n.gain.value = v;
    return n;
  };
  const midL = g(0.5), midR = g(0.5), sideL = g(0.5), sideR = g(-0.5);
  const sideToL = g(1), sideToR = g(-1);
  air.connect(splitter);
  splitter.connect(midL, 0);
  splitter.connect(midR, 1);
  midL.connect(mid);
  midR.connect(mid);
  splitter.connect(sideL, 0);
  splitter.connect(sideR, 1);
  sideL.connect(sideSum);
  sideR.connect(sideSum);
  sideSum.connect(sideHp);
  sideHp.connect(sideWidth);
  mid.connect(merger, 0, 0);
  mid.connect(merger, 0, 1);
  sideWidth.connect(sideToL);
  sideToL.connect(merger, 0, 0);
  sideWidth.connect(sideToR);
  sideToR.connect(merger, 0, 1);

  const makeup = ctx.createGain();
  makeup.gain.value = dbToGain(p.makeup);

  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = p.ceiling;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.12;
  limiter.knee.value = 0;
  const ceilingClip = ctx.createWaveShaper();
  ceilingClip.curve = ceilingCurve(p.ceiling);
  ceilingClip.oversample = "2x";

  hp.connect(comp);
  comp.connect(sat);
  sat.connect(satTrim);
  satTrim.connect(air);
  merger.connect(makeup);
  makeup.connect(limiter);
  limiter.connect(ceilingClip);

  const nodes: ChainNodes = { hp, comp, sat, satTrim, air, sideWidth, makeup, limiter, ceilingClip };
  return { input: hp as AudioNode, output: ceilingClip as AudioNode, nodes };
}

/** Smoothly move a live chain to new parameters (no clicks). */
export function applyParams(ctx: BaseAudioContext, n: ChainNodes, p: MasterParams) {
  const t = ctx.currentTime;
  const ramp = 0.03;
  n.comp.threshold.setTargetAtTime(p.threshold, t, ramp);
  n.comp.ratio.setTargetAtTime(p.ratio, t, ramp);
  n.comp.attack.setTargetAtTime(p.attack / 1000, t, ramp);
  n.comp.release.setTargetAtTime(p.release / 1000, t, ramp);
  n.sat.curve = saturationCurve(p.drive);
  n.satTrim.gain.setTargetAtTime(saturationTrim(p.drive), t, ramp);
  n.air.gain.setTargetAtTime(p.air, t, ramp);
  n.sideWidth.gain.setTargetAtTime(p.width / 100, t, ramp);
  n.makeup.gain.setTargetAtTime(dbToGain(p.makeup), t, ramp);
  n.limiter.threshold.setTargetAtTime(p.ceiling, t, ramp);
  n.ceilingClip.curve = ceilingCurve(p.ceiling);
}

/** Render the processed chain for a whole buffer, faster than real time. */
export function renderOffline(buffer: AudioBuffer, p: MasterParams): Promise<AudioBuffer> {
  const offline = new OfflineAudioContext(
    2,
    Math.ceil(buffer.duration * buffer.sampleRate),
    buffer.sampleRate,
  );
  const chain = buildChain(offline, p);
  const src = offline.createBufferSource();
  src.buffer = buffer;
  src.connect(chain.input);
  chain.output.connect(offline.destination);
  src.start(0);
  return offline.startRendering();
}

/* ── Buffers & measurement ──────────────────────────────────────────────── */

/** Minimal shape of an AudioBuffer, so measurement and encoding run in Node tests. */
export interface PcmLike {
  numberOfChannels: number;
  length: number;
  sampleRate: number;
  getChannelData(ch: number): Float32Array;
}

export function toStereo(ctx: BaseAudioContext, buffer: AudioBuffer): AudioBuffer {
  if (buffer.numberOfChannels >= 2) return buffer;
  const out = ctx.createBuffer(2, buffer.length, buffer.sampleRate);
  const data = buffer.getChannelData(0);
  out.getChannelData(0).set(data);
  out.getChannelData(1).set(data);
  return out;
}

/** RMS-based loudness estimate: -0.691 + 10*log10(sum of channel mean squares). */
export function analyzeBuffer(buffer: PcmLike) {
  let energy = 0;
  let peak = 0;
  for (let ch = 0; ch < Math.min(2, buffer.numberOfChannels); ch++) {
    const data = buffer.getChannelData(ch);
    let sum = 0;
    for (let i = 0; i < data.length; i++) {
      const v = data[i];
      sum += v * v;
      const a = Math.abs(v);
      if (a > peak) peak = a;
    }
    energy += sum / data.length;
  }
  return {
    lufsEst: -0.691 + 10 * Math.log10(Math.max(energy, 1e-12)),
    peakDb: gainToDb(peak),
  };
}

export function computePeaks(buffer: PcmLike, buckets: number): Float32Array {
  const peaks = new Float32Array(buckets);
  const L = buffer.getChannelData(0);
  const R = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : L;
  const per = Math.max(1, Math.floor(buffer.length / buckets));
  for (let b = 0; b < buckets; b++) {
    let m = 0;
    const start = b * per;
    const end = Math.min(buffer.length, start + per);
    const step = Math.max(1, Math.floor(per / 256));
    for (let i = start; i < end; i += step) {
      const a = Math.max(Math.abs(L[i]), Math.abs(R[i]));
      if (a > m) m = a;
    }
    peaks[b] = m;
  }
  return peaks;
}

/** Synthesized demo groove: Am–F–C–G chords, bass, kick, hats, pluck melody. */
export function makeDemoBuffer(ctx: BaseAudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const seconds = 16;
  const buffer = ctx.createBuffer(2, sr * seconds, sr);
  const L = buffer.getChannelData(0);
  const R = buffer.getChannelData(1);
  const bpm = 96;
  const beat = 60 / bpm;
  const chords = [
    [110.0, 220.0, 261.63, 329.63], // Am
    [87.31, 174.61, 220.0, 261.63], // F
    [130.81, 261.63, 329.63, 392.0], // C
    [98.0, 196.0, 246.94, 293.66], // G
  ];
  const melody = [440, 523.25, 659.25, 523.25, 349.23, 440, 523.25, 440, 523.25, 659.25, 783.99, 659.25, 587.33, 493.88, 587.33, 493.88];
  let seed = 22222;
  const noise = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x40000000 - 1;
  };
  for (let i = 0; i < L.length; i++) {
    const t = i / sr;
    const bar = Math.floor(t / (beat * 4)) % 4;
    const chord = chords[bar];
    const beatPos = (t % beat) / beat;
    let v = 0;
    for (let c = 1; c < 4; c++) {
      v += 0.055 * Math.sin(2 * Math.PI * chord[c] * t) + 0.02 * Math.sin(2 * Math.PI * chord[c] * 2.001 * t);
    }
    const bassEnv = Math.exp(-beatPos * 4);
    v += 0.3 * bassEnv * Math.sin(2 * Math.PI * chord[0] * t);
    if (beatPos < 0.22) {
      const kt = beatPos * beat;
      v += 0.55 * Math.exp(-kt * 22) * Math.sin(2 * Math.PI * (120 - 70 * Math.min(1, kt * 14)) * kt);
    }
    const off = ((t + beat / 2) % beat) / beat;
    if (off < 0.08) v += 0.06 * Math.exp(-off * 40) * noise();
    const step = Math.floor(t / (beat / 2)) % 16;
    const stepPos = (t % (beat / 2)) / (beat / 2);
    const note = melody[step];
    v += 0.11 * Math.exp(-stepPos * 3.2) * (Math.sin(2 * Math.PI * note * t) + 0.35 * Math.sin(2 * Math.PI * note * 2 * t));
    const fade = Math.min(1, t / 0.05, (seconds - t) / 0.25);
    const wobble = 0.012 * Math.sin(2 * Math.PI * 0.25 * t);
    L[i] = v * fade * (0.92 + wobble);
    R[i] = v * fade * (0.92 - wobble) + 0.02 * Math.sin(2 * Math.PI * chord[2] * 1.003 * t) * fade;
  }
  // Peak to -3 dB so there is headroom to master into.
  let peak = 0;
  for (let i = 0; i < L.length; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const scale = dbToGain(-3) / Math.max(peak, 1e-9);
  for (let i = 0; i < L.length; i++) {
    L[i] *= scale;
    R[i] *= scale;
  }
  return buffer;
}

/* ── WAV export with ID3 + LIST INFO tags ─────────────────────────────────────── */

export interface WavTags {
  title?: string;
  artist?: string;
  isrc?: string;
}

/**
 * ID3v2.3 tag (TIT2 title, TPE1 artist, TSRC ISRC) for an `id3 ` WAV chunk.
 * TSRC is the standard ISRC field that taggers and distributors read; RIFF
 * INFO has no real ISRC field (its "ISRC" id means "Source").
 */
export function buildId3Tag(tags: WavTags): Uint8Array | null {
  const frames: Uint8Array[] = [];
  const add = (id: string, value?: string) => {
    if (!value) return;
    const latin1 = Array.from(value).every((ch) => ch.charCodeAt(0) < 0x100 && ch.length === 1);
    let body: Uint8Array;
    if (latin1) {
      body = new Uint8Array(1 + value.length);
      body[0] = 0x00; // ISO-8859-1
      for (let i = 0; i < value.length; i++) body[1 + i] = value.charCodeAt(i);
    } else {
      body = new Uint8Array(3 + value.length * 2);
      body[0] = 0x01; // UTF-16 with BOM
      body[1] = 0xff;
      body[2] = 0xfe;
      for (let i = 0; i < value.length; i++) {
        const c = value.charCodeAt(i);
        body[3 + i * 2] = c & 0xff;
        body[4 + i * 2] = c >> 8;
      }
    }
    const frame = new Uint8Array(10 + body.length);
    for (let i = 0; i < 4; i++) frame[i] = id.charCodeAt(i);
    new DataView(frame.buffer).setUint32(4, body.length, false); // v2.3: plain big-endian
    frame.set(body, 10);
    frames.push(frame);
  };
  add("TIT2", tags.title);
  add("TPE1", tags.artist);
  add("TSRC", tags.isrc);
  if (!frames.length) return null;
  const size = frames.reduce((n, f) => n + f.length, 0);
  const tag = new Uint8Array(10 + size);
  tag.set([0x49, 0x44, 0x33, 0x03, 0x00, 0x00], 0); // "ID3" v2.3.0, no flags
  tag[6] = (size >> 21) & 0x7f; // syncsafe size
  tag[7] = (size >> 14) & 0x7f;
  tag[8] = (size >> 7) & 0x7f;
  tag[9] = size & 0x7f;
  let off = 10;
  for (const f of frames) {
    tag.set(f, off);
    off += f.length;
  }
  return tag;
}

/**
 * Stereo PCM WAV (16-bit with TPDF dither, or 24-bit). Title, artist and ISRC
 * are written twice: as an `id3 ` chunk (ID3v2.3 TIT2/TPE1/TSRC, which is
 * where taggers and distributors look for an ISRC) and as RIFF LIST/INFO
 * (INAM, IART, plus ISRC for tools that read it from there).
 * `random` is injectable so tests can make the dither deterministic.
 */
export function encodeWav(
  buffer: PcmLike,
  bits: 16 | 24,
  tags: WavTags,
  random: () => number = Math.random,
): ArrayBuffer {
  const channels = 2;
  const frames = buffer.length;
  const bytesPerSample = bits / 8;
  const blockAlign = channels * bytesPerSample;
  const dataBytes = frames * blockAlign;
  const encoder = new TextEncoder();

  const infoChunks: { id: string; text: Uint8Array; padded: number }[] = [];
  ([["INAM", tags.title], ["IART", tags.artist], ["ISRC", tags.isrc]] as const).forEach(([id, value]) => {
    if (!value) return;
    const text = encoder.encode(value + "\0");
    const padded = text.length + (text.length % 2);
    infoChunks.push({ id, text, padded });
  });
  const listBytes = infoChunks.length
    ? 8 + 4 + infoChunks.reduce((sum, c) => sum + 8 + c.padded, 0)
    : 0;
  const id3 = buildId3Tag(tags);
  const id3Padded = id3 ? id3.length + (id3.length % 2) : 0;
  const id3Bytes = id3 ? 8 + id3Padded : 0;
  const totalBytes = 44 + listBytes + dataBytes + id3Bytes;
  const out = new ArrayBuffer(totalBytes);
  const view = new DataView(out);
  const bytes = new Uint8Array(out);
  let off = 0;
  const writeStr = (s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off++, s.charCodeAt(i));
  };
  const writeU32 = (v: number) => {
    view.setUint32(off, v, true);
    off += 4;
  };
  const writeU16 = (v: number) => {
    view.setUint16(off, v, true);
    off += 2;
  };

  writeStr("RIFF");
  writeU32(totalBytes - 8);
  writeStr("WAVE");
  writeStr("fmt ");
  writeU32(16);
  writeU16(1);
  writeU16(channels);
  writeU32(buffer.sampleRate);
  writeU32(buffer.sampleRate * blockAlign);
  writeU16(blockAlign);
  writeU16(bits);

  if (infoChunks.length) {
    writeStr("LIST");
    writeU32(listBytes - 8);
    writeStr("INFO");
    infoChunks.forEach((c) => {
      writeStr(c.id);
      writeU32(c.text.length);
      bytes.set(c.text, off);
      off += c.padded;
    });
  }

  writeStr("data");
  writeU32(dataBytes);
  const L = buffer.getChannelData(0);
  const R = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : L;
  for (let i = 0; i < frames; i++) {
    for (const sample of [L[i], R[i]]) {
      let s = clamp(sample, -1, 1);
      if (bits === 16) {
        s += (random() - random()) / 32768; // TPDF dither
        view.setInt16(off, clamp(Math.round(s * 32767), -32768, 32767), true);
        off += 2;
      } else {
        const v = clamp(Math.round(s * 8388607), -8388608, 8388607);
        view.setUint8(off, v & 0xff);
        view.setUint8(off + 1, (v >> 8) & 0xff);
        view.setUint8(off + 2, (v >> 16) & 0xff);
        off += 3;
      }
    }
  }

  if (id3) {
    writeStr("id3 ");
    writeU32(id3.length);
    bytes.set(id3, off);
    off += id3Padded;
  }
  return out;
}

export function safeFilename(name: string, fallback: string): string {
  const cleaned = String(name || "")
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || fallback;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
