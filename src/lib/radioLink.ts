// Where the RADIO nav link goes (Karl, 5 Dec 2026): "when signed in the link
// that says radio displays all the tracks, if you have not created an account
// it plays the Melori Radio Show. The sign in changes the way RADIO reacts."
//
//   signed in  → /music  (the library: every album and single)
//   signed out → /shows  (the free Melori Radio Show, the same one on the door)
//
// The station page (/social/radio) still exists and is still reached from the
// player's radio button; only the nav link changed.
export const RADIO_HREF_MEMBER = "/music";
export const RADIO_HREF_GUEST = "/shows";

export function radioHref(signedIn: boolean): string {
  return signedIn ? RADIO_HREF_MEMBER : RADIO_HREF_GUEST;
}
