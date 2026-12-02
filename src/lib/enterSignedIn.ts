// Leave the signed-out world with a FULL page load, never a soft navigation.
//
// Why (Karl, 2 Dec 2026: Google sign-in in the iPhone app "keeps restarting"):
// `/` is two different pages under one URL. Signed out, the proxy rewrites it
// to the door (/platform); signed in, it is the app home. Since the homepage
// rebuild the door is a STATIC page, and Next's client router keeps static
// payloads for minutes (staleTimes.static). A member who signs in without a
// page load (the app's deep-link exchange, the email form, the login form)
// still has the door's payload cached under `/`, so the next soft navigation
// to `/` showed the door again, <DoorSessionForward> bounced them to /music,
// Home sent them back to `/`, and round it went.
//
// A real page load throws the router cache away, and the next request for `/`
// reaches the proxy with the session cookie. Use this for every SUCCESSFUL
// sign-in hand-off. Failure paths can stay on router.replace.
export function enterSignedIn(path: string, mode: "replace" | "push" = "replace"): void {
  if (typeof window === "undefined") return;
  if (mode === "push") window.location.assign(path);
  else window.location.replace(path);
}
