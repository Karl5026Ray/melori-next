// scripts/messages-profile-links.test.ts
//
// Karl, 9 Dec 2026: "when in messages, a person should be able to click on a
// person's profile and go to the profile. Currently it does nothing."
//
// Pins:
//   1. profileHref builds /social/profile/<username> and returns null without one.
//   2. Wiring: the conversation header wraps the other member's picture AND name
//      in ProfileLinkWrap fed by otherUser.username.
//   3. Wiring: message-bubble avatars link through ProfileLinkWrap, and the
//      message query actually selects the sender's username (without it every
//      bubble would silently fall back to a non-link).
//
// Run:  npx tsx scripts/messages-profile-links.test.ts
import fs from "node:fs";
import path from "node:path";
import { profileHref } from "../src/components/social/messages/ProfileLinkWrap";

let pass = 0;
let fail = 0;
const check = (cond: unknown, label: string) => {
  if (cond) { pass++; console.log(`  ok    ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}`); }
};
const read = (p: string) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");

console.log("profileHref");
check(profileHref("karlray") === "/social/profile/karlray", "username -> profile path");
check(profileHref("  gloria ") === "/social/profile/gloria", "trims whitespace");
check(profileHref("a b") === "/social/profile/a%20b", "encodes unsafe characters");
check(profileHref(null) === null, "null username -> no link");
check(profileHref("") === null, "empty username -> no link");

console.log("conversation header wiring");
const convo = read("src/app/social/messages/[conversationId]/page.tsx");
const headerStart = convo.indexOf("<ProfileLinkWrap");
const headerEnd = convo.indexOf("</ProfileLinkWrap>", headerStart);
const header = headerStart >= 0 && headerEnd > headerStart ? convo.slice(headerStart, headerEnd) : "";
check(header.includes("username={otherUser?.username}"), "header link uses otherUser.username");
check(header.includes("otherUser?.avatar_url"), "header link contains the picture");
check(header.includes("otherUser?.display_name"), "header link contains the name");
check(/sender:profiles![a-z_]+\(id, username,/.test(convo), "message query selects sender username");

check(convo.includes("message={withSender(msg, otherUser)}"), "live (realtime) messages get the sender filled in");
check(/msg\.sender_id !== otherUser\.id/.test(convo), "sender is only filled for the other member's messages");

console.log("message bubble wiring");
const bubble = read("src/components/social/messages/MessageBubble.tsx");
check(bubble.includes("username={message.sender?.username}"), "bubble avatar links via sender username");
const bubbleWrap = bubble.slice(bubble.indexOf("<ProfileLinkWrap"), bubble.indexOf("</ProfileLinkWrap>"));
check(bubbleWrap.includes("message.sender?.avatar_url"), "bubble link contains the avatar");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
