import "../auth-door.css";
import SignupTheme from "@/components/signupTheme/SignupTheme";

// Sign-up / sign-in door: the site menu is hidden while this page is open
// (see src/app/auth-door.css). "/" for a signed-out visitor is rewritten to
// /platform, so the home-page door gets this too. `display: contents` means
// the wrapper adds no box of its own — the page lays out exactly as before.
export default function DoorLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth-door-shell" style={{ display: "contents" }}>
      {children}
      {/* The Melori theme, looping quietly while people sign up. Bottom corner:
          the homepage header owns the top-right (Sign in / Join free). */}
      <SignupTheme placement="bottom" />
    </div>
  );
}
