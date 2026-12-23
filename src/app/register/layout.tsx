import type { Metadata } from "next";
import "../auth-door.css";
import SignupTheme from "@/components/signupTheme/SignupTheme";

// Page-specific title and sharing text (Skip report, Dec 2026): the tab and
// link previews used to say only "MELORI MUSIC".
const description =
  "Create your free Melori account. Press play free; a free account unlocks every full song, live rooms, radio and cinema.";
export const metadata: Metadata = {
  title: { absolute: "Create Your Free Melori Account" },
  description,
  alternates: { canonical: "/register" },
  openGraph: {
    title: "Create Your Free Melori Account",
    description,
    url: "/register",
    images: [{ url: "/images/og-card.png", width: 1200, height: 630, alt: "Melori" }],
  },
  twitter: { card: "summary_large_image", title: "Create Your Free Melori Account", description, images: ["/images/og-card.png"] },
};

// Sign-up / sign-in door: the site menu is hidden while this page is open
// (see src/app/auth-door.css). "/" for a signed-out visitor is rewritten to
// /platform, so the home-page door gets this too. `display: contents` means
// the wrapper adds no box of its own — the page lays out exactly as before.
export default function DoorLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth-door-shell" style={{ display: "contents" }}>
      {children}
      {/* The Melori theme, looping quietly while people sign up. */}
      <SignupTheme />
    </div>
  );
}
