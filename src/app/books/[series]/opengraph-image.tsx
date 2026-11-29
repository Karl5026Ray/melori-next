import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { BOOK_SERIES, coverUrlFor, seriesById } from "@/lib/books";

// The link preview for /books/<series>: that collection's real covers on the
// Melori stage colours, with the share link at the bottom. Built from the
// covers already in src/lib/books.ts, so a new book shows up here on its own.
// The Melori Band uses Karl's own all-ten artwork (public/images/books-og.jpg).

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Books by Karl Ray";

export function generateStaticParams() {
  return BOOK_SERIES.map((s) => ({ series: s.id }));
}

// Covers hosted on Melori itself ("/images/...") are read from public/ and
// inlined: the image is built at deploy time, before those files are online.
async function imageSrc(src: string): Promise<string> {
  if (/^https?:\/\//.test(src)) return src;
  const file = await readFile(path.join(process.cwd(), "public", src));
  const type = src.endsWith(".png") ? "image/png" : src.endsWith(".webp") ? "image/webp" : "image/jpeg";
  return `data:${type};base64,${file.toString("base64")}`;
}

export default async function Image({ params }: { params: Promise<{ series: string }> }) {
  const series = seriesById((await params).series);

  if (!series || series.id === "melori-band") {
    return new ImageResponse(
      // eslint-disable-next-line @next/next/no-img-element
      <img src={await imageSrc("/images/books-og.jpg")} width={1200} height={630} alt="" />,
      size,
    );
  }

  const covers = await Promise.all(
    series.books.map(coverUrlFor).filter((u): u is string => !!u).slice(0, 10).map(imageSrc),
  );
  const n = Math.max(covers.length, 1);
  // One row up to five covers, two rows above that; covers keep a 2:3 shape.
  const perRow = n <= 5 ? n : Math.ceil(n / 2);
  const rows = Math.ceil(n / perRow);
  const coverH = rows === 1 ? 330 : 172;
  const coverW = Math.round((coverH * 2) / 3);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #1a0f3d 0%, #2b1260 55%, #12082a 100%)",
          color: "white",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", fontSize: 58, fontWeight: 800, letterSpacing: -1 }}>{series.name}</div>
        <div style={{ display: "flex", fontSize: 26, color: "#ff7a1a", fontWeight: 700, marginTop: 6, textTransform: "uppercase", letterSpacing: 2 }}>
          {`${series.audience} · by Karl Ray`}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 16, marginTop: 22, width: perRow * (coverW + 18) }}>
          {covers.map((src) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={src.slice(-40)}
              src={src}
              width={coverW}
              height={coverH}
              alt=""
              style={{ borderRadius: 8, objectFit: "cover", boxShadow: "0 10px 30px rgba(0,0,0,0.5)" }}
            />
          ))}
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 22,
            background: "#ff6a00",
            borderRadius: 999,
            padding: "10px 36px",
            fontSize: 30,
            fontWeight: 800,
          }}
        >
          melorimusic.org/books
        </div>
      </div>
    ),
    size,
  );
}
