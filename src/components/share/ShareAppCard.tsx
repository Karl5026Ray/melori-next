"use client";

import { useEffect, useState } from "react";
import { Copy, Share2 } from "lucide-react";
import { SHARE_APP_URL } from "@/lib/appLinks";
import { canOpenShareSheet, shareLink } from "@/lib/nativeShare";

// "Share Melori" on /share. One big button opens the phone's own share sheet
// (Messages, WhatsApp, Instagram, email...). The link is melorimusic.org/app,
// which sends each phone to its own store (App Store, or the Android beta
// until Play is public), so the person you share with lands on the right
// install page. Where there's no share sheet (most desktops, older app
// builds on Android) the copy-link and direct buttons below do the job.

const TITLE = "Melori Music";
const TEXT =
  "I'm on Melori: free music from independent artists, live rooms and radio. Get the app:";

export default function ShareAppCard() {
  const [sheet, setSheet] = useState(false);
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => setSheet(canOpenShareSheet()), []);

  const openSheet = async () => {
    setNote(null);
    const result = await shareLink({ title: TITLE, text: TEXT, url: SHARE_APP_URL });
    if (result === "shared") setNote("Thanks for sharing Melori!");
    if (result === "unavailable") setSheet(false);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(SHARE_APP_URL);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt("Copy this link:", SHARE_APP_URL);
    }
  };

  const enc = encodeURIComponent;
  const direct = [
    { label: "Text", href: `sms:?&body=${enc(`${TEXT} ${SHARE_APP_URL}`)}` },
    { label: "WhatsApp", href: `https://api.whatsapp.com/send?text=${enc(`${TEXT} ${SHARE_APP_URL}`)}` },
    { label: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${enc(SHARE_APP_URL)}` },
    { label: "X", href: `https://twitter.com/intent/tweet?text=${enc(TEXT)}&url=${enc(SHARE_APP_URL)}` },
  ];

  return (
    <section className="rounded-2xl border border-brand-border bg-brand-surface p-5">
      <h2 className="text-lg font-bold">Share the app</h2>
      <p className="mt-1 text-sm text-text-secondary">
        Send Melori to a friend. The link opens the right store on their phone.
      </p>

      {sheet && (
        <button
          type="button"
          onClick={openSheet}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-brand-primary px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-brand-primary-dark"
        >
          <Share2 className="h-4 w-4" aria-hidden />
          Share Melori
        </button>
      )}

      <div className="mt-3 flex items-center gap-2 rounded-xl border border-brand-border bg-brand-background px-3 py-2">
        <span className="min-w-0 flex-1 truncate text-sm text-text-secondary">{SHARE_APP_URL}</span>
        <button
          type="button"
          onClick={copy}
          className="flex shrink-0 items-center gap-1.5 rounded-full border border-brand-border px-3 py-1.5 text-xs font-semibold text-text-primary hover:bg-white/5"
        >
          <Copy className="h-3.5 w-3.5" aria-hidden />
          {copied ? "Copied" : "Copy link"}
        </button>
      </div>

      <div className="mt-3 grid grid-cols-4 gap-2">
        {direct.map((d) => (
          <a
            key={d.label}
            href={d.href}
            target={d.href.startsWith("sms:") ? undefined : "_blank"}
            rel="noopener noreferrer"
            className="rounded-xl border border-brand-border bg-white/[0.03] px-2 py-2 text-center text-xs font-semibold text-text-primary hover:border-brand-primary"
          >
            {d.label}
          </a>
        ))}
      </div>

      {note && (
        <p className="mt-3 text-sm text-brand-primary" role="status">
          {note}
        </p>
      )}
    </section>
  );
}
