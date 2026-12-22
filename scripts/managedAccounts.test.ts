import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  artistEmail,
  artistHandle,
  isManaging,
  parseManagerSession,
} from "../src/lib/managedAccounts";

const saved = {
  userId: "karl",
  memberId: "shadai",
  name: "Karl",
  accessToken: "a",
  refreshToken: "r",
};

// Saved session: whole or nothing.
assert.deepEqual(parseManagerSession(JSON.stringify(saved)), saved);
for (const bad of [null, "", "{", "null", "[]", JSON.stringify({ ...saved, refreshToken: "" }), JSON.stringify({ ...saved, memberId: undefined })]) {
  assert.equal(parseManagerSession(bad), null);
}

// "Back to Karl" only shows inside the account it was set aside for.
const s = parseManagerSession(JSON.stringify(saved));
assert.equal(isManaging(s, "shadai"), true);
assert.equal(isManaging(s, "karl"), false);
assert.equal(isManaging(s, "a-stranger"), false);
assert.equal(isManaging(s, null), false);
assert.equal(isManaging(null, "shadai"), false);

// Names and addresses for new artists.
assert.equal(artistHandle("Jade"), "jade");
assert.equal(artistHandle("Gloria Joy Rivers"), "gloriajoyrivers");
assert.equal(artistHandle("!!!"), "");
assert.equal(artistEmail("Karl@gmail.com", "jade"), "karl+jade@gmail.com");
assert.equal(artistEmail("karl+x@gmail.com", "jade"), "karl+jade@gmail.com");
assert.equal(artistEmail("karl@melori.org", "jade"), null);
assert.equal(artistEmail(null, "jade"), null);

// The server rules that keep this from being a back door.
const route = readFileSync("src/app/api/my-artists/switch/route.ts", "utf8");
const token = route.indexOf("generateLink(");
for (const check of [
  "requireAuth(request)",
  "rateLimit(",
  '.eq("manager_id", managerId)',
  '.eq("member_id", memberId)',
  'manager?.status !== "active"',
  'member.role === "admin"',
]) {
  const at = route.indexOf(check);
  assert.ok(at > 0 && at < token, `${check} must run before a token is made`);
}
const sql = readFileSync("supabase/migrations/121_managed_accounts.sql", "utf8");
assert.match(sql, /enable row level security/);
assert.match(sql, /revoke all on public\.managed_accounts from anon, authenticated/);
assert.doesNotMatch(sql, /create policy/i);

// Signing out never leaves the manager's session behind (both sign-outs).
const signOut = readFileSync("src/lib/authSession.ts", "utf8");
assert.equal(signOut.split("  clearManagerSession();").length - 1, 2);

console.log("managedAccounts: ok");
