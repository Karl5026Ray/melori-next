// scripts/sonicclean.test.ts
//
// Karl, 12 Dec 2026: put SONICCLEAN Mastering Studio on Melori "under the
// humanizer", then "Remove the current humanzer with it" and "name that
// section Sonicclean". Pins: the Studio tab is Sonicclean and the Humanizer
// code is gone; the WAV encoder writes valid headers and tags; the soft
// ceiling never passes the limit; the batch scripts carry the settings and
// can't be broken by a folder name; and nothing in Sonicclean calls a server.
//
// Run:  npx tsx scripts/sonicclean.test.ts
import fs from "node:fs";
import path from "node:path";
import {
  analyzeBuffer,
  ceilingCurve,
  dbToGain,
  encodeWav,
  safeFilename,
  saturationCurve,
  type PcmLike,
} from "../src/app/studio/components/mastering/engine";
import {
  buildBashScript,
  buildChecklistMarkdown,
  buildPythonScript,
  CHECKLIST_ITEMS,
  DEFAULT_BATCH,
} from "../src/app/studio/components/mastering/batchScripts";

let pass = 0;
let fail = 0;
const check = (cond: unknown, label: string) => {
  if (cond) { pass++; console.log(`  ok    ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}`); }
};
const root = path.join(__dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
const exists = (p: string) => fs.existsSync(path.join(root, p));

// ── Studio wiring ──────────────────────────────────────────────────────────
const page = read("src/app/studio/page.tsx");
check(/\{ id: "sonicclean", label: "Sonicclean"/.test(page), "Studio has a Sonicclean tab");
check(/activeTab === "sonicclean" && <SonicCleanStudio/.test(page), "the tab renders SonicCleanStudio");
check(!/humaniz/i.test(page), "Studio page no longer mentions the Humanizer");
check(/for \(let pass = 0;[^]*?renderOffline\(e\.buffer, p\)[^]*?e\.measuredProcessed = measured\.lufsEst;/.test(read("src/app/studio/components/mastering/SonicCleanStudio.tsx")), "Normalize re-renders and reports the measured loudness, not a guess");
check(!exists("src/app/studio/components/humanizer"), "Humanizer components are deleted");
check(!exists("src/app/api/studio/humanize"), "Humanizer API routes are deleted");
check(!exists("src/app/api/admin/humanizer-access"), "Humanizer admin route is deleted");

// ── Runs on the device only ────────────────────────────────────────────────
for (const f of ["engine.ts", "batchScripts.ts", "SonicCleanStudio.tsx"]) {
  const src = read(`src/app/studio/components/mastering/${f}`);
  check(!/\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|authFetch|supabase/.test(src), `${f} makes no network calls`);
}

// ── Curves ─────────────────────────────────────────────────────────────────
for (const db of [-3, -1, -0.3]) {
  const c = ceilingCurve(db);
  const lim = dbToGain(db);
  check(Math.max(...Array.from(c, Math.abs)) <= lim + 1e-6, `soft ceiling at ${db} dB never passes the limit`);
}
const lin = saturationCurve(0);
check(Math.abs(lin[0] + 1) < 1e-6 && Math.abs(lin[lin.length - 1] - 1) < 1e-6, "zero drive is a straight line");
const sat = saturationCurve(30);
check(Math.abs(sat[sat.length - 1] - 1) < 1e-6, "saturation keeps full scale at full scale");

// ── WAV encoder ────────────────────────────────────────────────────────────
const fakeBuffer = (frames: number, value: number): PcmLike => {
  const L = new Float32Array(frames).fill(value);
  const R = new Float32Array(frames).fill(-value);
  return { numberOfChannels: 2, length: frames, sampleRate: 44100, getChannelData: (ch) => (ch === 0 ? L : R) };
};
const ascii = (dv: DataView, off: number, n: number) =>
  String.fromCharCode(...Array.from({ length: n }, (_, i) => dv.getUint8(off + i)));

{
  const wav = encodeWav(fakeBuffer(10, 0.5), 24, { title: "Black Planet", artist: "Karl Ray", isrc: "QT8CJ2692541" });
  const dv = new DataView(wav);
  check(ascii(dv, 0, 4) === "RIFF" && ascii(dv, 8, 4) === "WAVE", "RIFF/WAVE header");
  check(dv.getUint32(4, true) === wav.byteLength - 8, "RIFF size matches the file");
  check(dv.getUint16(22, true) === 2 && dv.getUint32(24, true) === 44100 && dv.getUint16(34, true) === 24, "fmt: stereo, 44.1 kHz, 24-bit");
  check(ascii(dv, 36, 4) === "LIST" && ascii(dv, 44, 4) === "INFO", "LIST/INFO tag chunk present");
  const text = new TextDecoder().decode(new Uint8Array(wav));
  check(text.includes("INAM") && text.includes("Black Planet"), "title tag (INAM) written");
  check(text.includes("IART") && text.includes("Karl Ray"), "artist tag (IART) written");
  check(text.includes("ISRC") && text.includes("QT8CJ2692541"), "ISRC tag written");
  const id3At = text.indexOf("id3 ");
  check(id3At > 0 && ascii(dv, id3At + 8, 3) === "ID3" && dv.getUint8(id3At + 11) === 3, "id3 chunk with an ID3v2.3 tag present");
  check(text.includes("TSRC") && text.indexOf("TSRC") > id3At, "ISRC written as ID3 TSRC (the standard ISRC field)");
  check(text.includes("TIT2") && text.includes("TPE1"), "title and artist written as ID3 TIT2/TPE1");
  check((dv.getUint32(id3At + 4, true) + 8 + id3At + (dv.getUint32(id3At + 4, true) % 2)) === wav.byteLength, "id3 chunk ends the file with correct size and padding");
  const dataAt = text.indexOf("data");
  check(dv.getUint32(dataAt + 4, true) === 10 * 2 * 3, "data chunk is frames × 2 ch × 3 bytes");
  const first = dv.getUint8(dataAt + 8) | (dv.getUint8(dataAt + 9) << 8) | (dv.getInt8(dataAt + 10) << 16);
  check(first === Math.round(0.5 * 8388607), "24-bit sample value is exact");
}
{
  const wav = encodeWav(fakeBuffer(4, 2), 16, {}, () => 0.5);
  const dv = new DataView(wav);
  check(ascii(dv, 36, 4) === "data", "no tags means no LIST chunk");
  check(dv.getInt16(44, true) === 32767 && dv.getInt16(46, true) === -32767, "16-bit clamps out-of-range samples");
}
{
  const a = analyzeBuffer(fakeBuffer(1000, 0.5));
  check(Math.abs(a.peakDb - 20 * Math.log10(0.5)) < 1e-6, "peak measured in dB");
  check(Math.abs(a.lufsEst - (-0.691 + 10 * Math.log10(0.5))) < 1e-6, "loudness estimate follows the RMS formula");
}
check(safeFilename('My/Song: "Mix"?', "master") === "MySong Mix", "unsafe filename characters are removed");
check(safeFilename("   ", "master") === "master", "empty title falls back");

// ── Batch scripts ──────────────────────────────────────────────────────────
const py = buildPythonScript({ ...DEFAULT_BATCH, target: -12, ceiling: -1.5, format: "flac" });
check(py.includes("TARGET_LUFS = -12.0") && py.includes("CEILING_DBTP = -1.5") && py.includes('OUTPUT_FORMAT = "flac"'), "Python script carries the settings");
check(py.includes('FILTERS = "highpass=f=24,highshelf=f=12000:g=1.2"'), "Python script carries the tone filters");
const pyEvil = buildPythonScript({ ...DEFAULT_BATCH, inputDir: 'a"; import os #' });
check(pyEvil.includes('DEFAULT_INPUT = "a\\"; import os #"'), "Python folder names are quoted safely");
const sh = buildBashScript({ ...DEFAULT_BATCH, inputDir: 'x"; rm -rf ~; echo "$(id)`id`\\' });
check(!/IN_DIR="[^"\n]*"[^\n]*;/.test(sh.split("\n").find((l) => l.startsWith("IN_DIR=")) ?? ""), "Bash folder names can't break out of quotes");
check(!/\$\(id\)|`id`/.test(sh), "Bash folder names drop $ and backticks");
check(buildBashScript({ ...DEFAULT_BATCH, highpass: false, air: false }).includes('-af "loudnorm=I=-14.0:TP=-1.0:LRA=11"'), "Bash uses loudnorm at the target");

// ── Checklist ──────────────────────────────────────────────────────────────
const md = buildChecklistMarkdown({ title: "T", artist: "", isrc: "X", notes: "", checked: CHECKLIST_ITEMS.map((_, i) => i === 0), date: "12/12/2026" });
check(md.startsWith("# Release checklist — T") && !md.includes("- Artist:") && md.includes("- ISRC: X"), "checklist header lists what was filled in");
check(md.includes("- [x] " + CHECKLIST_ITEMS[0]) && md.includes("- [ ] " + CHECKLIST_ITEMS[1]), "ticks carry into the Markdown");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
