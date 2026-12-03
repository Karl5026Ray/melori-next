import "../auth-door.css";
import SignupTheme from "@/components/signupTheme/SignupTheme";

// Sign-up / sign-in door: the site menu is hidden while this page is open
// (see src/app/auth-door.css). "/" for a signed-out visitor is rewritten to
// /platform, so the home-page door gets this too. `display: contents` means
// the wrapper adds no box of its own — the page lays out exactly as before.
// Set data-melori-member on <html> BEFORE first paint when a session cookie is
// present, so a signed-in member never sees the sign-up parts flash. Same
// cookie names the proxy and the transport bar test (src/lib/authStorageKey).
// DoorSessionMode confirms it against the real session and clears it if the
// cookie is stale.
const MEMBER_FLAG_SCRIPT = `(function(){try{var c=document.cookie.split(";");for(var i=0;i<c.length;i++){var p=c[i].trim(),e=p.indexOf("=");if(e<1||!p.slice(e+1))continue;var n=decodeURIComponent(p.slice(0,e));if(/^melori-auth(\\.\\d+)?$/.test(n)||/^sb-.+-auth-token(\\.\\d+)?$/.test(n)){document.documentElement.setAttribute("data-melori-member","");return}}}catch(_){}})();`;

export default function DoorLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth-door-shell" style={{ display: "contents" }}>
      <script dangerouslySetInnerHTML={{ __html: MEMBER_FLAG_SCRIPT }} />
      {children}
      {/* The Melori theme, looping quietly while people sign up. Bottom corner:
          the homepage header owns the top-right (Sign in / Join free).
          Guests only: members are home, not signing up. */}
      <div className="door-guest-only" style={{ display: "contents" }}>
        <SignupTheme placement="bottom" />
      </div>
    </div>
  );
}
