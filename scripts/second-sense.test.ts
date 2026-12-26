/* eslint-disable no-console */
// scripts/second-sense.test.ts
//
// Second Sense (public/second-sense.html + second-sense-dsp.js) promises that
// audio never leaves the device and that its readings are right. Pins both:
//   • loudness, tempo, key and hard-stop detection against known signals;
//   • the page runs under Melori's CSP (worker is a same-origin file) and makes
//     no network calls;
//   • /second-sense is routed.
//
// Run:  npx tsx scripts/second-sense.test.ts

import { readFileSync } from "node:fs";
import { summarizeNames, validateName } from "@/lib/secondSenseNames";

let checks = 0;
let failures = 0;
const expect = (cond: boolean, label: string) => {
  checks += 1;
  if (cond) console.log(`  ok    ${label}`);
  else { failures += 1; console.log(`  FAIL  ${label}`); }
};

const html = readFileSync("public/second-sense.html", "utf8");
const dsp = readFileSync("public/second-sense-dsp.js", "utf8");
type Reading = { lufs: number; bpm: number; key: string; fade: number; clips: number; end: { cut: number } };
const analyze = new Function(`${dsp};return analyze`)() as (l: Float32Array, r: Float32Array) => Reading;

const SR = 48000;
const sine = new Float32Array(SR * 15).map((_, i) => 0.1 * Math.sin((2 * Math.PI * 997 * i) / SR));
expect(Math.abs(analyze(sine, sine).lufs + 20) < 0.1, "a -20 dBFS 997 Hz tone reads -20 LUFS");

const chords = [[60, 64, 67], [65, 69, 72], [67, 71, 74], [60, 64, 67]];
const song = (sec: number, fade: number) =>
  new Float32Array(SR * sec).map((_, i) => {
    const t = i / SR;
    const beat = t % (60 / 90);
    let v = 0.4 * Math.exp(-beat * 18) * Math.sin(345 * beat);
    for (const m of chords[Math.floor(t / (240 / 90)) % 4]) v += 0.06 * Math.sin(2 * Math.PI * 440 * 2 ** ((m - 69) / 12) * t);
    return v * Math.min(1, (sec - t) / fade);
  });
const faded = analyze(song(45, 8), song(45, 8));
expect(Math.round(faded.bpm) === 90, "tempo of a 90 BPM track");
expect(faded.key === "C major", "key of a C major track");
expect(faded.fade >= 2, "an 8 second fade is heard as a fade");
const chopped = song(45, 0.001);
expect(analyze(chopped, chopped).end.cut > -40, "a file that ends mid-note is flagged as cut off");

expect(html.includes("new Worker('/second-sense-dsp.js')"), "worker is a same-origin file (CSP has no blob: workers)");
const calls = (html + dsp).match(/\bfetch\([^)]*\)/g) ?? [];
expect(calls.length === 1 && calls[0].includes("/api/second-sense/names?q=") && !/XMLHttpRequest|sendBeacon|WebSocket/.test(html + dsp), "the only network call is the song-name lookup: audio and lyrics stay on the device");

const apple = [
  { trackName: "Portrait", artistName: "A", releaseDate: "2019-01-01T00:00:00Z", trackViewUrl: "https://music.apple.com/us/x" },
  { trackName: "Portrait (feat. C)", artistName: "B", releaseDate: "2020-01-01T00:00:00Z", trackViewUrl: "javascript:alert(1)" },
  { trackName: "Portrait", artistName: "a" },
  { trackName: "Portrait of Love", artistName: "D" },
  { artistName: "no title" },
];
const names = summarizeNames("portrait!", apple);
expect(names.exactCount === 2 && names.similar.length === 1, "same name counted once per artist, near matches kept apart");
expect(names.exact[1].url === "", "only Apple links survive");
expect(names.exact[0].url === "https://music.apple.com/us/x" && html.includes("l.href=x.url"), "a match links straight to that song");
expect(html.includes(">Search ${x[0]} ") && html.includes("These open search pages, not specific songs"), "search links are labelled as searches");
expect(summarizeNames("x", null).exactCount === 0, "a bad answer from Apple is an empty list, not a crash");
expect(validateName("  ") === null && validateName("!!!") === null && validateName("Hold Me") === "Hold Me", "empty names are refused");
const phoneMenu = readFileSync("src/components/MobileTabBar.tsx", "utf8");
const topBar = readFileSync("src/components/Header.tsx", "utf8");
expect(
  [phoneMenu, topBar].every((f) => /<a\s+href=\{SECOND_SENSE_NAV_ITEM\.href\}/.test(f)),
  "the phone menu and the desktop bar link to it with a full page load",
);
const studio = readFileSync("src/app/studio/page.tsx", "utf8");
expect(/id: "sonicclean"[^\n]*\n\s*\{ id: "secondsense"/.test(studio), "the Studio lists it right after Sonicclean");
expect(/activeTab === "secondsense" &&[^]*?<iframe\s+src=\{SECOND_SENSE_NAV_ITEM\.href\}/.test(studio), "the Studio tab opens it");
expect(html.includes('<a href="/" target="_top"'), "its Melori link leaves the Studio frame");
expect(!/claude/i.test(html), "no Claude account wording on the public page");
expect(readFileSync("next.config.js", "utf8").includes('destination: "/second-sense.html"'), "/second-sense is routed");

console.log(`\n${checks - failures}/${checks} checks passed`);
if (failures > 0) process.exit(1);
