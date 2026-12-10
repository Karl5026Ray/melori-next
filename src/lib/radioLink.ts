// Where the RADIO nav link goes (Karl, 5 Dec 2026): "when signed in the link
// that says radio displays all the tracks, if you have not created an account
// it plays the Melori Radio Show. The sign in changes the way RADIO reacts."
//
//   (was) signed in → /music, signed out → /shows
//
// Changed 9 Dec 2026 (Karl): "Radio should bring up the transport, currently it
// brings up the music catalog." Signed-in members now land on the station page
// (/social/radio) with its player; Music stays one tap away as its own tile.
// Signed-out visitors still get the free Melori Radio Show.
//
// The station never starts on its own: Karl's standing rule is that sound plays
// only when a member taps play.
//
//   signed in  → /social/radio (the Melori Radio station + player)
//   signed out → /shows        (the free Melori Radio Show)
export const RADIO_HREF_MEMBER = "/social/radio";
export const RADIO_HREF_GUEST = "/shows";

export function radioHref(signedIn: boolean): string {
  return signedIn ? RADIO_HREF_MEMBER : RADIO_HREF_GUEST;
}
