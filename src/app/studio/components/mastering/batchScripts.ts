// SONICCLEAN batch script builder. Generates scripts the artist downloads and
// runs on their own computer to loudness-normalize a whole folder. Melori
// never runs these; they are plain text built in the browser.

export interface BatchOptions {
  target: number;
  ceiling: number;
  format: "wav" | "flac" | "mp3";
  inputDir: string;
  outputDir: string;
  highpass: boolean;
  air: boolean;
}

export const DEFAULT_BATCH: BatchOptions = {
  target: -14,
  ceiling: -1.0,
  format: "wav",
  inputDir: "input",
  outputDir: "mastered",
  highpass: true,
  air: true,
};

function toneFilters(opts: BatchOptions): string[] {
  const filters: string[] = [];
  if (opts.highpass) filters.push("highpass=f=24");
  if (opts.air) filters.push("highshelf=f=12000:g=1.2");
  return filters;
}

export function buildPythonScript(opts: BatchOptions): string {
  const filters = toneFilters(opts);
  const lines = [
    "#!/usr/bin/env python3",
    '"""Batch loudness normalization.',
    "",
    "Measures each track with pyloudnorm (BS.1770 integrated loudness),",
    "applies exact gain to the target, and writes the result with FFmpeg.",
    "Tags from each source file (title, artist, ISRC, etc.) are carried",
    "into the output file so the audio keeps its correct identity.",
    "",
    "Setup:  pip install pyloudnorm soundfile   (FFmpeg must be on PATH)",
    "Usage:  python3 batch_master.py [--input DIR] [--output DIR]",
    '"""',
    "",
    "import argparse",
    "import subprocess",
    "import sys",
    "import tempfile",
    "from pathlib import Path",
    "",
    "import numpy as np",
    "import pyloudnorm as pyln",
    "import soundfile as sf",
    "",
    "TARGET_LUFS = " + opts.target.toFixed(1),
    "CEILING_DBTP = " + opts.ceiling.toFixed(1),
    "OUTPUT_FORMAT = " + JSON.stringify(opts.format),
    "FILTERS = " + JSON.stringify(filters.join(",")),
    "DEFAULT_INPUT = " + JSON.stringify(opts.inputDir || "input"),
    "DEFAULT_OUTPUT = " + JSON.stringify(opts.outputDir || "mastered"),
    'AUDIO_EXTENSIONS = {".wav", ".mp3", ".flac", ".ogg", ".m4a", ".aif", ".aiff"}',
    'CODECS = {"wav": ["pcm_s24le"], "flac": ["flac"], "mp3": ["libmp3lame", "-b:a", "320k"]}',
    "",
    "",
    "def run(cmd):",
    "    subprocess.run(cmd, check=True, capture_output=True, text=True)",
    "",
    "",
    "def master_file(source, destination, tmpdir):",
    '    decoded = Path(tmpdir) / "decoded.wav"',
    '    gained = Path(tmpdir) / "gained.wav"',
    "",
    "    # Decode (and apply the optional tone filters) to float WAV.",
    '    cmd = ["ffmpeg", "-y", "-v", "error", "-i", str(source), "-map", "0:a"]',
    "    if FILTERS:",
    '        cmd += ["-af", FILTERS]',
    '    cmd += ["-c:a", "pcm_f32le", str(decoded)]',
    "    run(cmd)",
    "",
    "    data, rate = sf.read(str(decoded), always_2d=True)",
    "    meter = pyln.Meter(rate)",
    "    loudness = meter.integrated_loudness(data)",
    "    if not np.isfinite(loudness):",
    '        raise ValueError("could not measure loudness (silent file?)")',
    "",
    "    gain_db = TARGET_LUFS - loudness",
    "    peak_db = 20 * np.log10(max(np.max(np.abs(data)), 1e-12))",
    "    # Respect the ceiling: never let the peak pass it.",
    "    gain_db = min(gain_db, CEILING_DBTP - peak_db)",
    "    data = np.clip(data * 10 ** (gain_db / 20), -1.0, 1.0)",
    '    sf.write(str(gained), data, rate, subtype="FLOAT")',
    "",
    "    # Encode, carrying the source file's tags into the output.",
    "    cmd = [",
    '        "ffmpeg", "-y", "-v", "error",',
    '        "-i", str(gained), "-i", str(source),',
    '        "-map", "0:a", "-map_metadata", "1",',
    '        "-c:a", *CODECS[OUTPUT_FORMAT],',
    "        str(destination),",
    "    ]",
    "    run(cmd)",
    "    return loudness, gain_db",
    "",
    "",
    "def main():",
    "    parser = argparse.ArgumentParser(description=__doc__)",
    '    parser.add_argument("--input", default=DEFAULT_INPUT)',
    '    parser.add_argument("--output", default=DEFAULT_OUTPUT)',
    "    args = parser.parse_args()",
    "",
    "    input_dir = Path(args.input)",
    "    output_dir = Path(args.output)",
    "    if not input_dir.is_dir():",
    '        print(f"Input folder not found: {input_dir}", file=sys.stderr)',
    "        return 1",
    "    output_dir.mkdir(parents=True, exist_ok=True)",
    "",
    "    sources = sorted(",
    "        p for p in input_dir.iterdir()",
    "        if p.is_file() and p.suffix.lower() in AUDIO_EXTENSIONS",
    "    )",
    "    if not sources:",
    '        print(f"No audio files found in {input_dir}")',
    "        return 0",
    "",
    "    failures = 0",
    "    with tempfile.TemporaryDirectory() as tmpdir:",
    "        for source in sources:",
    '            destination = output_dir / (source.stem + "." + OUTPUT_FORMAT)',
    "            try:",
    "                loudness, gain_db = master_file(source, destination, tmpdir)",
    "                print(",
    '                    f"{source.name}: {loudness:.1f} LUFS, "',
    '                    f"gain {gain_db:+.1f} dB -> {destination.name}"',
    "                )",
    "            except Exception as exc:",
    "                failures += 1",
    '                print(f"{source.name}: FAILED ({exc})", file=sys.stderr)',
    "",
    '    print(f"Done: {len(sources) - failures}/{len(sources)} mastered "',
    '          f"to {TARGET_LUFS:.0f} LUFS, ceiling {CEILING_DBTP:.1f} dBTP.")',
    "    return 1 if failures else 0",
    "",
    "",
    'if __name__ == "__main__":',
    "    sys.exit(main())",
    "",
  ];
  return lines.join("\n");
}

/** Strip characters that could break out of a double-quoted bash string. */
export function cleanShellDir(s: string, fallback: string): string {
  return String(s || "").replace(/["$`\\]/g, "").trim() || fallback;
}

export function buildBashScript(opts: BatchOptions): string {
  const filters = toneFilters(opts);
  filters.push(
    "loudnorm=I=" + opts.target.toFixed(1) + ":TP=" + opts.ceiling.toFixed(1) + ":LRA=11",
  );
  const codec = { wav: "pcm_s24le", flac: "flac", mp3: "libmp3lame -b:a 320k" }[opts.format];
  const lines = [
    "#!/usr/bin/env bash",
    "# Batch loudness normalization with FFmpeg's loudnorm filter.",
    "# Tags from each source file are carried into the output, so every",
    "# track keeps its correct title, artist, and ISRC.",
    "# Usage: chmod +x batch_master.sh && ./batch_master.sh",
    "set -euo pipefail",
    "",
    'IN_DIR="' + cleanShellDir(opts.inputDir, "input") + '"',
    'OUT_DIR="' + cleanShellDir(opts.outputDir, "mastered") + '"',
    'TARGET_LUFS="' + opts.target.toFixed(1) + '"',
    'CEILING_DBTP="' + opts.ceiling.toFixed(1) + '"',
    "",
    'mkdir -p "$OUT_DIR"',
    "count=0",
    "for ext in wav mp3 flac ogg m4a aif aiff; do",
    '  for src in "$IN_DIR"/*."$ext"; do',
    '    [ -e "$src" ] || continue',
    "    stem=$(basename \"$src\" | sed 's/\\.[^.]*$//')",
    '    dest="$OUT_DIR/$stem.' + opts.format + '"',
    '    echo "Mastering: $src -> $dest"',
    '    ffmpeg -y -v error -i "$src" \\',
    "      -map 0:a -map_metadata 0 \\",
    '      -af "' + filters.join(",") + '" \\',
    "      -ar 48000 -c:a " + codec + ' "$dest"',
    "    count=$((count + 1))",
    "  done",
    "done",
    'echo "Done: $count file(s) normalized toward $TARGET_LUFS LUFS (ceiling $CEILING_DBTP dBTP)."',
    "",
  ];
  return lines.join("\n");
}

export const CHECKLIST_ITEMS = [
  "Loudness in range for the target platform (e.g. about −14 LUFS for streaming)",
  "Peak ceiling respected (−1.0 dBTP or lower)",
  "A/B check done: processed vs raw, on headphones and a small speaker",
  "Correct title, artist, and ISRC tags embedded in the export",
  "Cover art checked: no brand logos, text readable at thumbnail size",
  "Distributor AI-disclosure question answered truthfully",
  "Release date and timezone confirmed with the distributor",
  "Promo posts held until the release is verified live on platforms",
];

export function buildChecklistMarkdown(args: {
  title: string;
  artist: string;
  isrc: string;
  notes: string;
  checked: boolean[];
  date: string;
}): string {
  const lines = [
    "# Release checklist" + (args.title ? " — " + args.title : ""),
    "",
    "- Date: " + args.date,
    args.artist ? "- Artist: " + args.artist : null,
    args.isrc ? "- ISRC: " + args.isrc : null,
    "",
    ...CHECKLIST_ITEMS.map((item, i) => "- [" + (args.checked[i] ? "x" : " ") + "] " + item),
    "",
    "## Notes",
    "",
    args.notes || "(none)",
    "",
  ].filter((line): line is string => line !== null);
  return lines.join("\n");
}
