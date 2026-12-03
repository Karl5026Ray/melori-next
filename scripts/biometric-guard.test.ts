/* eslint-disable no-console */
// scripts/biometric-guard.test.ts
//
// TRIPWIRE for Illinois BIPA (740 ILCS 14). Melori is run from Chicago and
// most members are in Illinois. BIPA lets any user sue, per violation, if a
// company captures a "biometric identifier" (face geometry, voiceprint,
// fingerprint, retina/iris scan) without a public retention policy and
// written consent first. Settlements run to hundreds of millions.
//
// As of 3 Dec 2026 Melori captures NONE of these (audit in
// docs/biometric-privacy.md): live rooms stream audio/video but nothing
// measures faces or voices, voice search uses the browser's own recognizer,
// and upload moderation asks a vision model about nudity, not identity.
//
// This test fails the build the moment something that WOULD capture
// biometrics is added: a face/voice-ID package, a browser face detector, a
// cloud face/speaker API, or LiveKit speaker/transcription agents. If it
// fails, do not just add an exception. Follow the checklist in
// docs/biometric-privacy.md (consent screen, retention schedule, privacy
// page) first, then list the file in ALLOWED with the date and the PR.
//
// Run:  npx tsx scripts/biometric-guard.test.ts

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = join(__dirname, "..");

/** Packages whose job is face, voice or body identification. */
const BANNED_PACKAGES: RegExp[] = [
  /^face-api/i,
  /^@vladmandic\/(face|human)/i,
  /^@mediapipe\/(face|tasks-vision)/i,
  /^@tensorflow-models\/(face|blazeface)/i,
  /^@aws-sdk\/client-rekognition$/i,
  /^@azure\/cognitiveservices-face$/i,
  /^@google-cloud\/vision$/i,
  /speaker[-_]?(id|recogn|verif|diariz)/i,
  /voice[-_]?(print|id|clone|biometric)/i,
  /fingerprintjs.*biometric/i,
  /^@livekit\/agents/i,
  /^@deepgram\/sdk$/i,
  /^assemblyai$/i,
  /^@picovoice\/eagle/i,
];

/** Source patterns that mean faces or voices are being measured/identified. */
const BANNED_SOURCE: { pattern: RegExp; why: string }[] = [
  { pattern: /\bnew\s+FaceDetector\s*\(/, why: "browser FaceDetector API" },
  { pattern: /\bdetectAllFaces\b|\bfaceLandmark|\bfaceDescriptor/i, why: "face geometry" },
  { pattern: /\bIndexFaces\b|\bSearchFacesByImage\b|\bCompareFaces\b/, why: "AWS Rekognition face search" },
  { pattern: /\bspeaker[_ ]?(identification|recognition|verification|diarization)\b/i, why: "speaker recognition" },
  { pattern: /\bvoice[_ ]?print\b/i, why: "voiceprint" },
  { pattern: /\b(voice_clone|cloneVoice|createVoiceClone|instant_voice_clone)\b/, why: "voice cloning of a user" },
  { pattern: /\bdiarize\s*[:=]\s*true\b/i, why: "speaker diarization" },
];

/** Files allowed to match, with the date and PR that added consent. */
const ALLOWED: Record<string, string> = {
  "scripts/biometric-guard.test.ts": "this guard itself",
  "docs/biometric-privacy.md": "the policy that describes the guard",
};

let checks = 0;
let failures = 0;
function fail(msg: string) {
  failures += 1;
  console.log(`  FAIL  ${msg}`);
}

// 1. package.json
const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
for (const dep of deps) {
  checks += 1;
  const hit = BANNED_PACKAGES.find((re) => re.test(dep));
  if (hit) fail(`package "${dep}" can capture biometrics (matched ${hit})`);
}

// 2. source files
const SCAN_DIRS = ["src", "supabase/functions", "mobile/src", "scripts"];
const EXT = /\.(ts|tsx|js|jsx|mjs|cjs|sql)$/;
function walk(dir: string, out: string[]) {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of entries) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (EXT.test(name)) out.push(full);
  }
}
const files: string[] = [];
for (const d of SCAN_DIRS) walk(join(ROOT, d), files);

for (const file of files) {
  const rel = relative(ROOT, file).split("\\").join("/");
  if (ALLOWED[rel]) continue;
  const text = readFileSync(file, "utf8");
  for (const { pattern, why } of BANNED_SOURCE) {
    checks += 1;
    if (pattern.test(text)) fail(`${rel}: ${why} (${pattern}) — see docs/biometric-privacy.md`);
  }
}

// 3. the public promise must stay on the privacy page
checks += 1;
const privacy = readFileSync(join(ROOT, "src/app/privacy/page.tsx"), "utf8");
if (!/Biometric information/.test(privacy) || !/Illinois\s+Biometric\s+Information\s+Privacy\s+Act/.test(privacy)) {
  fail("src/app/privacy/page.tsx lost its Biometric information section");
}

// 4. self-test: the patterns really catch what they are meant to
const SELF = [
  ["face-api.js", true],
  ["@vladmandic/human", true],
  ["@livekit/agents", true],
  ["livekit-client", false],
  ["livekit-server-sdk", false],
  ["sharp", false],
] as const;
for (const [name, banned] of SELF) {
  checks += 1;
  const hit = BANNED_PACKAGES.some((re) => re.test(name));
  if (hit !== banned) fail(`self-test: "${name}" should ${banned ? "" : "not "}be banned`);
}

console.log(`\nbiometric-guard: ${checks - failures}/${checks} checks passed, ${files.length} files scanned`);
if (failures) process.exit(1);
