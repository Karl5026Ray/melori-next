# Lessons

Patterns to not repeat. Each entry is a correction that cost real time.

## Migrations

- **Never trust the local `supabase/migrations` folder alone.** This repo has
  had prefix collisions at 021, 048 and 054 where a file existed but was never
  applied to production. Confirm against the live project ledger
  (`list_migrations` on `ouvovhwizsuhjxxmccex`, *not* `wwkeypbfwenmcphorvyc`)
  before choosing a number or assuming something landed.
  `npm run test:migration-prefix` guards the filenames; it cannot guard what
  was applied.

## Apple / iOS

- **The native app IS the website.** `server.url` points at melorimusic.org, so
  "remove it from the iOS app" is never a native change — it is a change to
  what the site serves when the `MeloriApp` user agent is present.
- **Physical goods must NOT use IAP.** Guideline 3.1.5(a). Merch and photo
  bookings being gated out of the app was over-correction: Apple *requires*
  them to use Stripe. Digital goods (subscriptions, coins, music) are the
  opposite. The rule splits on what is being sold, not on where.
- **Auto-renew off is not a cancellation.** `DID_CHANGE_RENEWAL_STATUS` with
  `AUTO_RENEW_DISABLED` means the subscriber has still paid through the period.
  Revoking there is the most common IAP integration bug and generates refunds.
- **Do not feed StoreKit amounts to `classifyPrice()`.** Its final safety net
  grants Superfan for any positive amount — correct for Stripe (one currency we
  set), silently wrong for Apple (storefront currency). Apple gets an explicit
  product-id map and no fallback.

- **A passing gate test is not a working gate.** `native-commerce-gate.test.ts`
  passed through all three rejections. It pinned routes and anchors; the leak was
  prices in `<span>`s and CTAs in `<button>`s. Test the OUTPUT a reviewer sees,
  not the mechanism you built.
- **Verify in a real browser, not in the source.** Loading the live site with
  `data-native-app="1"` set and enumerating *visibly rendered* price/CTA text
  found eight leaks in minutes that reading the code had not. Do this before
  telling Apple anything is fixed.
- **`force-dynamic` is not an option on this codebase.** It makes Next stamp
  `no-store`, which iOS WKWebView treats as a failed load (issue #280). Any
  "just read the user agent on the server" fix will break the app worse than the
  bug it fixes.

## Billing

- **A tier that is on sale must exist end to end.** Snappd had live Stripe
  payment links and a signup tile, but no case in `classifyPrice()` and no room
  in the `profiles_role_check` constraint. A $14.99/mo buyer would have been
  provisioned as a $2.99 Superfan. Selling something is not the same as being
  able to deliver it — check the classifier AND the database constraint.
- **A code-only fix can be worse than the bug.** Teaching `classifyPrice()` to
  return "snappd" without extending the CHECK constraint would have made the
  webhook raise 23514, return 500, and let Stripe retry forever against a
  customer who had already been charged. Schema and code ship together.

## Process

- **Verify state before destroying it.** Asked to "stop the review because it
  got rejected", the rejection could not be confirmed — the last rejection
  email was four days old and build 21 had only a TestFlight notice. Cancelling
  an in-review submission on an unverified assumption throws away days.
- **Check the paperwork dependency first.** No IAP product can be created until
  the Paid Applications Agreement, banking and tax forms are complete. A day of
  code is worthless if that gate is closed.

- **Run the whole unit suite, not the suites you think are relevant.** A
  VideoCard layout change passed `test:mirror-loop` and `test:video-mirror`
  locally and then failed CI, because `test:mobile-layout` held a separate
  contract on the same JSX. CI runs `npm run test:unit` (32 suites); anything
  less than that locally is a guess, not a check.
- **"Tests pass" is not "the feature works".** A Mirror change imported its
  guard function into the component but never called it. `tsc` was clean and
  every assertion passed, because the tests exercised the helper directly and
  nothing asserted the component used it. When a fix is wiring, assert on the
  wiring.
- **When a test blocks a change, read why it exists before deleting it.** The
  16:9 YouTube stage was a deliberate contract protecting landscape posts from
  cropping, not stale cruft. The right move was to supersede it in place with
  the reason and keep the original intent, not to quietly drop the assertion.
- **Quote ratios, not one screen's pixels.** A comment explaining the Mirror
  fix led with "447x251 inside 447x610" — measurements from one browser pane —
  and read as a claim that Mirror renders at 447px. The source files are
  1080x1920 and the defect was the SHAPE of the stage, which costs a vertical
  post its height at any size or pixel density. State the ratio; the pixels are
  an example, not the point.

## Monitoring

- **A health check that doesn't call the dependency can't see it fail.**
  /api/health reported "healthy" for over two months while every moderation
  call got a 401, because it only checked DNS and the home page. Anything that
  fails open (moderation, email, analytics) needs a health check that uses the
  real credentials, plus an alert someone actually receives. A green status
  nobody reads is not monitoring.
- **"Replaced the token" is not "fixed the token".** The Cloudflare token was
  swapped on 31 Aug and kept failing. On `/ai/*`, code 10000 means the token
  lacks the Workers AI permission. After changing any credential, check the
  endpoint it serves before calling it done.
- **The Claude browser pane's "Copy" buttons don't reach the OS clipboard
  when Claude clicks them.** Three token swaps failed because Karl pasted
  whatever was already on his clipboard (the account ID), not the token. When
  a secret has to move from a dashboard into Vercel, have the human select the
  value and press Ctrl+C themselves. Have them check the prefix (`cfut_` /
  `cfat_`) before saving, then prove the result with /api/health, not with
  "saved".
- **Vercel truncates env var names** (`CLOU…OKEN` vs `CLOU…T_ID`). Tell people
  to filter by name with the search box before editing a row.
- **Tailwind only scans `src/app` and `src/components`.** Class names written
  in `src/lib` (e.g. a gradient stored in a data file) are never generated and
  render as nothing. Keep class strings in components.
- **Melori pages are named for what they are, not for Karl** (2026-10-02: "I
  didn't need it to say Karl Ray Books, just Books"). Melori is a platform for
  every creator, so page titles and nav labels stay generic.

## Data access

- **A client write policy on a server-only table is pure attack surface.**
  conversation_members had `INSERT WITH CHECK (user_id = auth.uid())` and an
  UPDATE policy with the same check. Every real write went through
  service-role routes, so the policies only let a stranger join any DM by id
  (and the UPDATE let them re-point their own row at it). Before adding a
  table, decide who writes it; if the answer is "our API", grant the client
  SELECT only.
- **Prove a security hole with a rolled-back probe before claiming it.** A DO
  block that sets `request.jwt.claims`, `SET LOCAL ROLE authenticated`, tries
  the attack, then `RAISE EXCEPTION` with the result rolls everything back and
  still reports what happened.
- **A form that "works" in the code can be writing to a table that isn't
  there.** The /karlray "Help us improve" form posted to public.feedback from
  006_feedback.sql, but 006 was never applied: on 2026-12-03 the table answered
  42P01 and every comment since launch had returned 500 and been lost, with no
  one told. When building on an existing table, query it on the live project
  first, and give any public form an error path someone actually sees.
- **Supabase MCP DROP/REVOKE statements wait for a human approval.** Unattended
  they time out at 180s with nothing applied. After one timeout, check the
  ledger and tell Karl; do not keep resending.

## Requirements

- **Restate nav moves as "X leaves A, goes to B" before planning.** "Mirror
  would become its own space" meant Mirror leaves the M menu's Social category
  for its own direct tile, with the new product taking its slot. It was read
  as dropping Mirror from the Social row with no home. When a request moves
  something, name both the old spot and the new spot back to Karl.

## Applying migrations

- **When apply_migration comes back "cancelled", the approval never reached
  Karl** (four times on 11 Oct, from his phone). Don't retry in a loop. Give
  him the SQL in a chat code block (copy button) for the Supabase SQL Editor
  in his phone browser, remind him the role dropdown must say postgres and to
  tap Run (and "Run this query" on the destructive-ops warning), verify with
  a read query, then add the ledger row to supabase_migrations.schema_migrations
  so list_migrations matches the repo.

## CI

- **Retiring a test means retiring its runner too.** On 2026-10-03 the deploy
  smoke spec and its `test:smoke` script were removed, but
  `.github/workflows/deploy-smoke.yml` stayed. It failed on every production
  deploy for ten days ("Missing script: test:smoke") and was misread as a
  merge accident. When removing a spec, grep `.github/workflows` for it and
  delete or update every caller, plus any secrets only it used.

## Rooms (LiveKit)

- **A planned reconnect looks exactly like a leave.** Promotion/demotion
  reconnects the room screen (disconnect, fetch a new token, connect), so
  LiveKit's participant_left for the old session lands before the new session
  exists. Checking "is this identity back?" at that instant says no, and the
  webhook marked a just-promoted guest left (Karl, 14 Oct, Cinema). Any
  server-side "they left" decision driven by a disconnect needs a grace window
  (src/lib/sessionGrace.ts), not a single check.

## Auth wall

- **No cookie is not signed out.** Safari evicts script-written cookies after 7
  days while the session lives on in the localStorage mirror. Every redirect
  the wall makes must keep the destination (?next=) and every page it lands on
  must forward a live session back there. Dropping the path turned a shared
  room link into "sign in again, then go find the room".
- **Read the user agent in the logs before guessing the device.** Karl's
  "shared link signs me out" was Safari, not the app: the link opened in the
  browser because the app has no universal links yet. The Supabase edge logs
  show it in one query.

## AI-generated text

- **Read the first real batch before trusting the job.** The SEO cron's first
  run (16 Oct) wrote 29 descriptions; one ended with the model's own aside
  ("Hmm, that repeats the platform name…") and one turned an admin note in a
  bio ("Comp/verified test artist account") into public search text. Unit
  tests on the cleaner had passed. Anything a model writes to a public page
  gets a validator for the failures you actually saw, and a human-readable
  sample checked after the first production run.

## Room layout

- **A few pixels on a seat is a layout change.** The triple voice ring (20 Oct)
  grew the Spaces stage label gap from gap-2.5 to gap-3; the 390x844 e2e budget
  (chat must end above the dock) failed by 2px. Rings, badges and labels on
  room seats must fit inside the existing gaps, and the Spaces/Cinema e2e specs
  must run before calling it done. In the cloud sandbox Playwright's pinned
  browser download is blocked, but a local Chromium exists: launch with
  executablePath /opt/pw-browsers/chromium-1194/chrome-linux/chrome.
