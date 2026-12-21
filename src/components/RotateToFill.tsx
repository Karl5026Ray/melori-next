"use client";

import { useEffect } from "react";

// Turn the phone sideways and the video you are watching fills the screen,
// everywhere on Melori and not only in Mirror (Karl, 21 Dec 2026: "fix all of
// the 1920x1080 videos to work as well").
//
// This marks the one video being watched with `data-watching`; the sideways
// rule in globals.css does the rest. Nothing moves in the page, so playback
// never restarts. It covers:
//   - <video controls>: artist pages, profiles, book trailers. Mirror cards,
//     rooms and calls have no native controls and are left alone.
//   - YouTube players marked `data-rotate-fill` (their src needs enablejsapi=1),
//     which report play and pause through postMessage.
const YOUTUBE = ["https://www.youtube.com", "https://www.youtube-nocookie.com"];
const PLAYING = 1;
const PAUSED = 2;
const ENDED = 0;

const youtubeFrames = () =>
  Array.from(document.querySelectorAll<HTMLIFrameElement>("iframe[data-rotate-fill]"));

export default function RotateToFill() {
  useEffect(() => {
    let current: HTMLElement | null = null;
    const release = (el: HTMLElement | null) => {
      if (!el || el !== current) return;
      el.removeAttribute("data-watching");
      current = null;
    };
    const watch = (el: HTMLElement) => {
      if (el === current) return;
      release(current);
      current = el;
      el.setAttribute("data-watching", "");
    };
    // Pausing sideways keeps the picture up; pausing upright lets go.
    const pause = (el: HTMLElement) => {
      if (window.innerWidth <= window.innerHeight) release(el);
    };

    const video = (e: Event) =>
      e.target instanceof HTMLVideoElement && e.target.controls ? e.target : null;
    const onPlay = (e: Event) => {
      const el = video(e);
      if (el) watch(el);
    };
    const onPause = (e: Event) => {
      const el = video(e);
      if (el && !el.ended) pause(el);
    };
    const onEnded = (e: Event) => release(video(e));

    // YouTube only reports its state to a page that says it is listening.
    const listen = (frame: HTMLIFrameElement) =>
      frame.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1 }), new URL(frame.src).origin);
    const onLoad = (e: Event) => {
      if (e.target instanceof HTMLIFrameElement && e.target.hasAttribute("data-rotate-fill")) listen(e.target);
    };
    const onMessage = (e: MessageEvent) => {
      if (!YOUTUBE.includes(e.origin) || typeof e.data !== "string") return;
      const frame = youtubeFrames().find((f) => f.contentWindow === e.source);
      if (!frame) return;
      try {
        const msg = JSON.parse(e.data);
        const state = msg.event === "onStateChange" ? msg.info : msg.info?.playerState;
        if (state === PLAYING) watch(frame);
        else if (state === PAUSED) pause(frame);
        else if (state === ENDED) release(frame);
      } catch {
        // Not a player message.
      }
    };

    // Media and load events don't bubble, so listen on the way down.
    document.addEventListener("play", onPlay, true);
    document.addEventListener("pause", onPause, true);
    document.addEventListener("ended", onEnded, true);
    document.addEventListener("load", onLoad, true);
    window.addEventListener("message", onMessage);
    // Players that loaded before this ran.
    youtubeFrames().forEach(listen);
    return () => {
      document.removeEventListener("play", onPlay, true);
      document.removeEventListener("pause", onPause, true);
      document.removeEventListener("ended", onEnded, true);
      document.removeEventListener("load", onLoad, true);
      window.removeEventListener("message", onMessage);
      release(current);
    };
  }, []);
  return null;
}
