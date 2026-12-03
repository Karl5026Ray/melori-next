import assert from "node:assert/strict";
import { cleanSpokenQuery, getRecognizer, voiceErrorMessage } from "../src/lib/voiceSearch";
import { photographyJsonLd, PHOTO_PHONE_TEL, PORTFOLIO_URL } from "../src/lib/karlray";

// Spoken phrases become clean queries.
assert.equal(cleanSpokenQuery("search for Gloria Joy Rivers."), "Gloria Joy Rivers");
assert.equal(cleanSpokenQuery("  Find me   gospel music "), "gospel music");
assert.equal(cleanSpokenQuery("play I'm Still Here"), "I'm Still Here");
assert.equal(cleanSpokenQuery("Kaiel R"), "Kaiel R");
assert.equal(cleanSpokenQuery("show me headshots?"), "headshots");

// Mic only where the browser can do it, never in the native shell.
class Fake {}
assert.equal(getRecognizer({ webkitSpeechRecognition: Fake }, false), Fake);
assert.equal(getRecognizer({ SpeechRecognition: Fake }, false), Fake);
assert.equal(getRecognizer({ webkitSpeechRecognition: Fake }, true), null);
assert.equal(getRecognizer({}, false), null);
assert.equal(getRecognizer(undefined, false), null);

assert.equal(voiceErrorMessage("aborted"), null);
assert.match(voiceErrorMessage("not-allowed")!, /Microphone is blocked/);

// Business schema: right name, phone, page; no street address (home studio).
const ld = photographyJsonLd("https://melorimusic.org");
assert.equal(ld.name, "Karl Ray Photography");
assert.equal(ld.telephone, PHOTO_PHONE_TEL);
assert.equal(ld.url, `https://melorimusic.org${PORTFOLIO_URL}`);
const addr = ld.address as Record<string, string>;
assert.equal(addr.addressLocality, "Chicago");
assert.equal(addr.streetAddress, undefined);
for (const o of ld.makesOffer as { itemOffered: { name: string } }[]) {
  assert.ok(!/photography photography/.test(o.itemOffered.name));
}
console.log("voice-search: ok");
