# 25-point site audit + repair (Karl, 23 Dec 2026)

- [x] Baseline: crawl of 175 pages, Lighthouse phone runs on 10 pages, phone + desktop screenshots
- [x] Resize Melori-hosted pictures (`src/lib/img.ts`); logo 645 KB -> 17 KB; WOE preview loads on demand
- [x] Artists, albums, /karlray, /gallery cached again (were `no-store`, the iOS in-app browser bug)
- [x] Real 404 for addresses that don't exist (`src/lib/appSegments.ts`); www.melori.org -> melori.org
- [x] Page tags: canonicals, unique titles, description lengths, real 1200x630 share card
- [x] Phone front page: header on one line, photo above the radio card, music button no longer covers play
- [x] Contrast, button names, gallery preview of 8, faces first on /artists, no jump from the Android strip
- [ ] Deploy, re-run the same measurements, score

# My Artists: one sign-in for every artist, 22 Dec 2026 (feat/my-artists)

Trigger: Karl, "because my artists are ai, I need an easier way to edit their pages and
signing into those accounts." Gloria Joy, Kaiel, RAH, BINO, SHADAI, and now Jade.

- [x] 121_managed_accounts: who runs which account. RLS on, no client policies, seeds Karl's five.
- [x] /my-artists + GET/POST /api/my-artists: list, open, add an artist (admin only).
- [x] POST /api/my-artists/switch: one-time token after link/active/not-admin checks; logged; rate limited.
- [x] Bar on every page inside an artist account: "You're on SHADAI's account / Back to Karl Ray".
- [x] No server route turns an artist session into Karl's (would make an artist login an admin login).
- [x] Clicked through on a phone-size browser against a fake backend: open, back, add Jade. 401/403s checked.
- [x] test:my-artists in test:unit; full test:unit + tsc clean.
- [ ] Karl's yes, then apply 121 to production BEFORE merging (the page needs the table).
- [ ] After merge: add Jade from the page, check one real switch and back.

# Melori Brain + Ask Melori, 18 Dec 2026 (feat/melori-brain)

Trigger: Karl, "just having the knowledge is good" — a checked, self-updating fact base
instead of an AI host that talks all day. Must cost nothing ("money is not flowing").

- [x] Renumbered to 120 after main added 119_album_buy_links (prefix collision avoided). pg_cron, pg_trgm present.
- [x] Dry run of the migration in a rolled-back transaction: 546 facts synced (13 artists, 90
      releases, 439 songs, 4 services); "who sings ride the wave", "kaiel r",
      "headshot", "relaunch" all return the right fact first.
- [x] /ask (public) + POST /api/ask: verified facts only, deduped, every question logged.
- [x] /admin/brain + /api/admin/brain: True / Not true, add/edit facts, open questions, Sync now.
- [x] test:melori-brain (34 checks) in test:unit; full test:unit + tsc clean.
- [x] 120 applied 19 Dec 2026 (ledger 120_melori_brain, cron brain-nightly-sync 17 9 * * *); first sync 546 facts.
- [ ] Karl verifies the 6 starter facts on /admin/brain.
- [ ] Merge, then check /ask live.
- Later (free): link "Ask Melori" from the door/footer; Jade reads the same facts.
# Signup + one CTA + books gift list, 18 Dec 2026 (fix/signup-cta-books)

From the Skip report (64/100, conversion weakest) and Karl + Tyrone's brief.

- [x] Signup button stays active on /platform join and /register; hint above the age box; an unticked box shows its reason next to the box (was: greyed-out button, no reason).
- [x] One phrase "Create free account" (door header + hero, Header bar + drawer, mobile tile, sign-in page link, teaser links, /register button).
- [x] One access line (src/lib/signupCopy.ts) on the door, /register and sign-in page; Karl's platform hero line, rooms named under it.
- [x] Register title "Create Your Free Melori Account"; sign-in titles; /login canonical -> /social/auth (the path every flow and the app already use).
- [x] /books gift form was NOT broken (submit "Send my gift" present, one real signup Dec 6). Added /admin/contacts + CSV so Karl can see the emails.
- [x] test:signup-copy (28) in test:unit; full test:unit + tsc clean.
- [ ] Karl reviews the preview, then merge.

# Apple sign-up handles + member page polish, 13 Dec 2026 (fix/apple-signup-usernames)

Trigger: Karl, "Ricardo Rivers' page is not right". Ricardo joined with Sign in with
Apple; Apple sends no username, so handle_new_user() made @user_c100fab9. 82 live
members had that placeholder. His .mov video is H.264 (checked with ffprobe), so the
video was NOT the problem.

- [x] 118: suggest_username(), handle_new_user() uses it + never fails on a clash, backfill
- [x] Dry run in a rolled-back DO block: 80 renamed, 2 left (New User, Melori Music), no new dupes
- [x] Old /social/profile/user_xxxxxxxx links resolve by id prefix (placeholderIdRange)
- [x] No "Free" label, no "Independent music advocate" filler; own page nudges to add a bio
- [x] test:profile-setup, test:migration-prefix, tsc
- [ ] Karl's go-ahead -> apply 118 to ouvovhwizsuhjxxmccex, confirm ledger, merge, check live page
- Noted, untouched: kinggmac85 / Kinggmac85 differ only by case (pre-existing).
- Open question for Karl: follower counts differ from real follows on 68/154 profiles.

# MM Talent — creator badges + The Drop, 9 Dec 2026 (BUILT on feat/mm-talent)

Source: MM Talent design canvas (badge system, hub, The Drop, claim flow), 9 Dec 2026.
Rules from Karl: every member is already approved; a badge only shows what you do.
Picking a badge is what opens The Drop. No gold check (it read as approval).

## Facts checked
- 112 was taken in the repo by 112_creator_welcome (PR #542) but is NOT in the live
  ledger. MM Talent is 113. Flagged to Karl: creator welcome migration never applied.
- Mirror reads social_videos, not feed_items (plan corrected): video drops insert a
  social_videos row too, so they show in Mirror. Songs/events stay in The Drop.
- Social group is capped at 4 for phones: MM Talent goes in the Community rail and
  desktop sidebar (TALENT_NAV_ITEM), not the group.

## Build
- [x] 113_mm_talent.sql applied to ouvovhwizsuhjxxmccex; ledger shows 113_mm_talent,
      RLS on, 3 policies, expiry trigger present.
- [x] src/lib/creativeRoles.ts (roles, normalize, badge size, drop input rules).
- [x] RoleBadge + MemberAvatar + DropCard components.
- [x] APIs: /api/social/talent (hub), /roles (GET/PUT), /drops (GET/POST/DELETE), /flyer-upload.
- [x] Pages: /social/talent, /social/talent/claim, /social/talent/drop.
- [x] Badge on profile pages; your own empty corner links to the claim flow.
- [ ] Phase 2: badge on avatars in Mirror cards, messages, rooms.
- [ ] M menu (phone) entry: needs Karl's call on where it goes (4-item cap).

## Review
- tsc clean; test:unit passes incl. new scripts/mm-talent.test.ts (42 checks).
- Local next build blocked in sandbox (Google Fonts unreachable); Vercel preview builds it.

# New signed-out homepage, 2 Dec 2026 (BUILT on feat/new-homepage)

Source: Karl's "Melori Homepage Build List" (2 Dec 2026).

- [x] /platform rebuilt as a cached server page (revalidate 300, no force-dynamic,
      no sign-in check in the render). Session forward + ?reason= stay client-side.
- [x] Hero: headline, Join free / Look around first, latest Melori Radio show
      (server-rendered ShowPlayer), hero photo + cast line (YARN note removed).
- [x] Six doors: Music /listen, Books /books, Radio /shows, Cinema /cinema,
      Photography gallery (+ "Book a session" phone link), Live Rooms /spaces.
- [x] Counts live: books from src/lib/books.ts (28), tracks from the catalog.
- [x] This week: RAH single (read live by slug), WOE Ch. 27 (placeholder still,
      links /books/woe until a public film link exists), Was It Just Business?
- [x] Start here: Pip video (link from books.ts) + Get the book.
- [x] Karl also wrote the book: WOE, Without The Blacks, Was It Just Business?
- [x] Creators row from published artists; sign-up form moved to the bottom.
- [x] Title + Open Graph / Twitter card for shared links.
- [x] Theme music toggle moves to the bottom corner on the homepage (it covered
      the new header's Sign in / Join free).
- [ ] Placeholders are hotlinked from Higgsfield's CDN (the sandbox could not
      download them). Swap lines in src/lib/homeDoor.ts as real images arrive.
- [ ] M menu second row hidden behind the bottom bar: NOT reproduced in a
      phone-sized browser at 6 sizes (320x460 to 390x844). Needs Karl's device
      + screenshot before changing anything.

## Review
- Unit suite (test:unit) passes, including new scripts/home-door.test.ts.
- Local production build passes; page prerenders as static with revalidation,
  and renders cleanly with every live read failing (Supabase unreachable in the
  sandbox) — the soft fallbacks hide the empty sections.
- 375px and 1440px screenshots: no horizontal overflow, no page errors.

# Front-door + artist page + books polish, 16 Nov 2026 (BUILT on feat/door-previews-artist-books)

Source: outside review Karl pasted 16 Nov (homepage, artist page, books, signup).

## Facts checked before planning (live DB + main 8f06957)
- Door (/platform) is a signup form first; "Inside Melori" cards sit BELOW it.
  Stream route answers 401 to signed-out visitors (PR #353, by design).
- 30-second preview files already exist for most catalog tracks
  (tracks.preview_url, e.g. karl-ray/krp-steppers/10-117-preview.mp3).
- Karl Ray's artist page = 60 curated releases + 9 studio items. The real
  duplicates: release #49 "Iceman Ball Out" vs studio single "ICEMAN Ball Out"
  (artist BINO). "Peace over EGO" (#72, single) sits beside the album
  "BINO - Peace Over Ego" (#24). "SHADAI - Ride The Wave" (#27) is already hidden.
- Bio is one line: "Founder of Melori Music. Independent artist, filmmaker, and curator."
- Review item "Superfan/Artist tiers exist" is STALE: Karl removed all paid
  tiers and money from Melori on 8 Sep 2026 (rows deleted). Not re-adding them.
- Books page: every book already has a blurb in src/lib/books.ts, but the page
  never renders blurbs, and "More Titles" drops the series descriptions —
  that's why Denny/WOE/WIJB/Right Before My Song look bare.
- Review claim "every Melori Band book pairs with a song" is NOT true. What is
  true: School Day Jams (10 learning songs) is on Melori. Copy says that instead.
- "Kaiel R" appears in 4 places in code; DB artist name is "KAIEL R".
- "Karl Ray Relaunch" is a studio album title; stores carry it as "RELAUNCH".

## 1. Door: listen before signup
- [x] New GET /api/tracks/[id]/preview: PUBLIC, but only for a hand-picked
      allowlist of track ids, and only the 30-sec preview file (never the master),
      short-lived signed URL. Everything else stays 401.
- [x] "Listen now" strip at the top of /platform (above "Create your account"):
      4-5 tracks, tap to play 30 sec, then "Make a free account for the full song."
- [x] Verify preview files are actually ~30 sec before listing them.
- [x] Proxy allowlist + test that a non-listed id still returns 401.

## 2. Artist page front door (Karl Ray)
- [x] Hide duplicates (is_published=false — reversible, nothing deleted).
- [x] "Start here" row above the grid: pinned releases, Christmas with KRP first
      through December (auto-drops off Jan 1).
- [x] Bio rewrite with exits: Books, RELAUNCH on Amazon Music, YouTube, Photography.
- [x] "Support Karl" line → outside link (no payments on Melori itself).

## 3. Books page
- [x] Render blurbs; single-book series get a wide card with description + blurb.
- [x] Denny copy adds the uncle-finishing-his-nephew's-book line (true per Karl).
- [x] Melori Band shelf: School Day Jams line + link; holiday "all ten" callout.

## 4. Polish
- [x] One spelling for KAIEL R everywhere.
- [x] Title-case release titles (keep deliberate all-caps: DANCE, WOE, REMADE,
      MILK & HONEY, LUSH LIFE, WOMEN ONLY, KRP).
- [x] Rename studio album "Karl Ray Relaunch" → "RELAUNCH".

## Verify
- [x] npm run test:unit (all suites) + tsc
- [ ] Vercel preview: signed out — door plays a preview, a non-listed track 401s,
      no master paths in HTML; artist page and books render on phone width.
- [x] Review section below when done.
## Karl's answers (16 Nov)
- Previews on the door: YES (30-sec, hand-picked). Picks are mine, editable in
  src/lib/doorPreviews.ts: Angels in the Snow, Velvet Ropes, Ready for a
  Blessing, Blessed Be Your Name, Nice to Meet You.
- Duplicates: hide ONLY the catalog "Iceman Ball Out" (#49). "Peace Over EGO"
  single stays next to the BINO album.
- Support: RELAUNCH on Amazon Music (amazon.com/dp/B0HKNJ43KR).
- Spelling: KAIEL R everywhere.

## Review
- Data changes applied to prod 16 Nov, all reversible. Old values saved in
  public._backup_review_polish_20261116 (RLS on, no anon/authenticated access):
  release #49 hidden; 14 release titles title-cased; track 103 title; studio
  album "Karl Ray Relaunch" -> "RELAUNCH" (+14 tracks' album field, slug
  unchanged so links still work); 4 studio tracks' artist -> "KAIEL R";
  Karl Ray bio rewritten.
- Not done, on purpose: no paid tiers (removed 8 Sep). No "every book pairs
  with a song" claim (false). No bulk-order offer on /books (not asked).
- test:unit green incl. new test:door-previews + test:front-door; tsc clean.

# AI SEO + public album pages, 15 Oct 2026 (feat/ai-seo-albums-public; migration 098 APPLIED to prod 15 Oct)

Karl: spend the Max plan's $100/mo Claude API credit on the best use.
Decision: search-result descriptions, because Melori's problem is traffic.
Karl, 15 Oct: "Open albums publicly" (listening stays members-only).

- [x] Wall: /albums/<slug> and /music/album/<slug> public; indexes stay gated
- [x] Storage paths stripped from the public album page (audio-files bucket is public)
- [x] Player: a stranger's 401 says "Sign in free to listen." not "Unable to play"
- [x] Migration 098: seo_description + seo_generated_at on artists/releases/studio_albums (ledger verified)
- [x] Hourly cron /api/cron/seo-descriptions (Claude Haiku, facts-only prompt, 30 rows/run)
- [x] Metadata prefers seo_description; canonicals; MusicGroup/MusicAlbum JSON-LD
- [x] robots + sitemap list album pages
- [x] test:unit green (new test:seo-albums); tsc clean. Local build blocked only by Google Fonts fetch in sandbox
- [ ] Vercel preview build green; signed-out album page renders, no .wav in HTML
- [ ] After merge: first cron runs fill rows; check spend in Console

# MM Auditions, 11 Oct 2026 (BUILT on feat/mm-auditions; migration 094 APPLIED to prod 11 Oct)

Karl: a room for directors to run table reads and auditions. Three types:
Table Read (everyone reads together), Audition (lobby, called in one at a
time), Callback (Audition, shortlist only). The DIRECTOR chooses per room:
OPEN (listed on /social/auditions, anyone signed in can enter the lobby) or
PRIVATE (invite code / named invites only). Files move through the room:
headshots, reels, scripts/sides (11 Oct correction).
Nav (Karl, 11 Oct): Mirror moves OUT of the M menu's Social category to its
own direct tile (its own For You destination, like Radio); MM Auditions takes
its slot in the Social category.

Built as room_formats on the existing `spaces` engine (roles, bans, stage
queue, LiveKit, teardown shared), with its own screen and route libs like
Cinema (no cross-imports; spaces-room.test isolation check extended).

## Facts from the code (main 5571c9e)
- No private rooms exist anywhere. Token route and roster GET check only auth
  + bans: anyone with a room id can join. Must be fixed for Auditions.
- Leaks: /api/mirror/live lists EVERY live room; Spaces list filters
  `neq cinema` only. Both must exclude audition formats (allowlist).
- Camera is granted only to `live_*` formats (roomMediaPolicy.ts:224).
- `spaces` / `space_participants` base tables + RLS are not in the repo.
  Read live RLS before writing the migration.
- Social nav capped at 4 (socialNav.ts); MobileTabBar + navContexts are
  hand-copied lists.
- No PDF upload exists. Model the bucket on 092 message-media.
- Next migration prefix 094; confirm against live ledger first.

## A. Database (094_mm_auditions.sql)
- [ ] A0. list_migrations + read live RLS on spaces/space_participants
- [ ] A1. room_format CHECK: re-list all 8 existing + table_read, audition,
      callback
- [ ] A2. `spaces.is_private bool` (director's choice at create; audition
      formats only), `invite_code text unique`
- [ ] A3. `space_access (space_id, user_id, status: invited|lobby|admitted|
      denied, character_name)` with RLS: host/mod manage, user reads own row
- [ ] A4. `audition_files (space_id, owner_id, kind: script|headshot|resume|
      reel, storage_path | external_url, page_count, current_page)`;
      private bucket `audition-docs`. Scripts: director uploads, every
      admitted reader sees. Headshots/resumes/reels: actor submits, only
      director + mods see. Reels default to a link (YouTube/Vimeo); upload
      cap TBD by Karl (storage cost)
- [ ] A5. Realtime on current_page so the director turns pages for the room

## B. Server
- [ ] B1. Create API: accept the 3 formats; private by default; mint invite code
- [ ] B2. Join-by-code route: valid code -> space_access row (lobby for
      audition/callback-open, admitted for table_read). Callback: code alone
      is not enough, must be pre-invited
- [ ] B3. livekit-token + participants GET: private rooms require admitted
      row (host/mods exempt). Lobby users get NO LiveKit token
- [ ] B4. Director actions: admit / send back to lobby / deny; assign character
- [ ] B5. Media policy branch: admitted readers get mic + camera
- [ ] B6. Script upload-url + signed read + set page routes
- [ ] B7. Exclude audition formats from /api/mirror/live and Spaces list;
      add to roomStatus, cron reminders path, admin list

## C. UI (src/app/social/auditions, src/components/social/auditions)
- [ ] C1. /social/auditions: my rooms + "Join with code"
- [ ] C2. Create page: pick type, title, upload sides (optional)
- [ ] C3. Room screen: video grid with character name on tiles, script panel
      (director pager, readers follow), lobby list for director
- [ ] C4. Lobby waiting screen for actors
- [ ] C5. Nav: MM Auditions replaces Mirror in the Social category
      (SOCIAL_NAV_ITEMS, MobileTabBar, Sidebar icon); Mirror becomes a direct
      M-menu tile; navContexts updated
- [ ] C6. Actor "Submit materials" sheet (headshot, resume, reel link) and a
      director "Submissions" panel per actor

## D. Verify
- [ ] D1. npm run test:unit (all suites) + new auditions tests (format
      routing, isolation, private-room token refusal, list exclusion)
- [ ] D2. tsc + build
- [ ] D3. Apply migration on a Supabase branch first, then prod
- [ ] D4. Preview deploy: two accounts, lobby -> admit -> camera -> page turn;
      third account with room id but no code is refused

## Recordings (Karl, 11 Oct)
- Record button, director only. Max 3 takes per session. Director can play
  and download. ALL takes + uploads deleted when the session ends (End, or
  /api/cron/audition-cleanup every 15 min for any other ending). Karl: "I
  don't want to have to pay for someone else's stuff" — strict, no retention.
- REC banner for everyone (room metadata flag, Illinois all-party consent);
  Mirror's recording routes refuse audition rooms.

## Review (11 Oct)
- Built: migration 094, 8 API routes + cleanup cron, room/lobby/create/home
  screens, pdf.js script viewer, M-menu Mirror bar, nav swap.
- Verified: tsc clean; full test:unit green (new test:auditions); RLS for 094
  on a stub of the live schema, 18/18 (scripts/auditions-rls.pg.mjs, run
  with pglite); Vercel preview build READY (local build can't reach Google
  Fonts from the sandbox).
- 094 applied 11 Oct by Karl in the Supabase SQL Editor (apply_migration
  via MCP was cancelled 4x: the approval never reached his phone). Verified
  live: is_private column, 5 tables, 5 policies, 3 helpers, new format CHECK
  (keeps live_*), private audition-docs bucket, new spaces/participants
  policies; anon reads run without error. Ledger row added by hand
  (20261011213900 094_mm_auditions) so list_migrations shows it — no drift.
- Still to test once 094 is live, on the preview with two accounts: open
  private audition -> join by code -> lobby -> let in -> camera both ways ->
  share PDF -> page turn follows -> record/stop/download -> End deletes takes
  and files; third account with the room id but no code gets nothing.
- Needs LiveKit egress env (already used by Mirror) for the record button;
  without it the button reports "Recording isn't set up".

## Next build: casting calls in Mirror (Karl, 11 Oct)
- Directors post a casting call card to Mirror that links to an OPEN audition.
  Needs scheduled sessions first, and a new non-video Mirror post type.
  Private rooms never linked publicly ("submit materials" instead).

## Out of scope (phase 2)
Recording/replays (LiveKit egress cost), scheduling, callback notes/ratings.

# Door conversion + privacy gaps, 2 Oct 2026 (A, B done; C next)

Source: an outside review of melorimusic.org, checked against the live site
and main (5e9b630). Kept: the parts that held up. Dropped: "Loading… stuck"
(it is the sr-only label on `app/loading.tsx`'s spinner, streamed before the
page in the same response; real visitors see a brief spinner) and "/explore,
/chat broken" (those routes never existed; the tab bar labels Explore and
Chat point at `/music` and `/social/messages`).

## A. Signed-out visitors bounce with no explanation (review item 2)
Today, signed out: `/music` and `/social/messages` (the tab bar's Explore and
Chat) and any made-up URL 307 to `/platform` (the sign-up door). Spaces,
Cinema, Faces and Radio already do it right: each sends you to a public page
that explains the product (`teaserFor` in `src/proxy.ts`, `FeatureTeaser`).

- [x] A1. New public teaser `src/app/listen/page.tsx` built on `FeatureTeaser`:
      what the catalog is (free to members, Karl Ray / Kaiel R / Gloria Joy
      Rivers and more), 3 points, one CTA to the door. Add `/listen` to
      PUBLIC_EXACT; map `/music` → `/listen` in TEASER_FOR.
      (Not making `/music` itself public: the catalog stays a members' perk.)
- [x] A2. `/social/messages` → `/platform?reason=chat` (no teaser page; a DM
      inbox has nothing to preview). The door reads `reason` and shows one
      line above the form: "Sign in to see your messages."
- [~] A3. SKIPPED (security over polish). Unknown paths: leave the door redirect for signed-out (keeps every
      gated path private without a list), but return a real 404 for paths
      that match no route AND no gated prefix. Investigate first: the proxy
      can't see Next's route table, so this may need a small list of known
      top-level segments. If that list would drift, SKIP A3 and say so.
- [x] Tests: extend `scripts/signup-wall.test.ts` (TEASERS table:
      `/music` → `/listen`; `/listen` public; `/social/messages` reason
      param). e2e: signed-out tap on the tab bar's Explore lands on /listen.

## B. The door sells nothing above the form (review item 4, the big one)
`src/app/platform/page.tsx` today: hero photo, "Create your account", one
sentence, the form. No proof the rooms exist, no way to look before joining.

- [x] B1. Three cards under the sign-up form (form stays first; nothing moves
      it down on a phone): MM Spaces → /spaces, MM Cinema → /cinema,
      Artists → /artists. Same purple/teal tokens as the rooms. Each card:
      icon, 4-word title, one line. No new data fetching.
- [x] B2. Lead card = Spaces (the daily-habit product we just rebuilt).
- [~] B3. Karl: NO. Optional, needs Karl: a live "N rooms live now" chip on the Spaces
      card, from a cached public count. Skip if it would show 0 most days;
      an empty-room signal hurts more than no signal.
- [x] Verify: Playwright screenshots of /platform at 390px and 1280px before
      and after; form still above the fold on 390x664; Lighthouse a11y no
      regression; ISR on `/` untouched (the door is a rewrite).

## C. Privacy policy gaps (review item 3), Karl's lawyer decides wording
Not legal advice. `src/app/privacy/page.tsx` (86 lines, updated Jun 29 2026)
names only Stripe and Resend. Missing, from what the code actually uses:
- [ ] C1. Service providers: Supabase (database/auth/storage), Vercel
      (hosting), LiveKit (live audio/video in rooms), PubNub (presence),
      Cloudflare, Google and Apple sign-in.
- [ ] C2. Recording: Melori Mirror DOES record live video
      (`/api/mirror/recording/start`, MirrorRecordingControls) for the
      for-you feed. Policy must say what is recorded, when (host-started),
      who can see it, and how to delete it. Spaces/Cinema rooms: confirm no
      LiveKit egress is used, then say so. Room chat is stored until deleted.
- [ ] C3. Retention: how long accounts, chat, reports and logs are kept.
- [ ] C4. Minimum age 16+ (Karl, 2 Oct), and a CCPA/state-rights line.
- [ ] I draft the text as a PR; Karl (or a lawyer) approves the wording. I
      do not ship policy text unreviewed.

## C0. Must-fix BEFORE the policy can be honest (audit, 2 Oct)
The current /privacy promises export (none exists), "purges everything" on
delete (wrong table names, FK failures, storage left behind), and a "cart"
(none). It names Stripe + Resend only. The code also does things no policy
should have to admit. Fix first, then write the policy for the fixed state.

Karl (2 Oct): "I need people to sign in otherwise listeners and speakers
alike are not safe. There is no more superfan accounts... Sign in to
participate."

- [ ] C0-1. Sign-in wall for the API (this branch, feat/signin-wall-api).
      The proxy never gates /api, so these GETs hand member data to anyone
      with curl: mirror/live, social/faces (who is live), profiles/feed
      (member directory + online list), social/profile/[username],
      social/profile/tabs (city, birthday, unmoderated photos),
      social/reshares, mirror/feed, social/videos (`select *`),
      videos/[id]/comments, photos/[id]/comments, spaces/[id]/comments,
      spaces/[id]/reactions, community/comments, spaces/[id]/playback.
      Each GET → requireAuth (401 signed out); each caller → authFetch.
      Public /artists/[slug]: remove the "Top fans" SuperfanButton and the
      public /api/artists/[slug]/superfans route (fans' names, sometimes real
      full_name, + listening history). /api/profiles/[id]/gallery stays
      public ONLY for a published artist's own profile.
      Test: a script that calls every listed handler with no token → 401.
- [ ] C0-2. Mirror recording (decision pending): sign-in alone does NOT fix
      this. A signed-in guest is still recorded without notice, and files
      sit in a PUBLIC bucket even after "Not now". Illinois: all-party
      consent. Recommend: banner for everyone + notice on join, private
      bucket until posted, "Not now" deletes, clean up orphans.
- [ ] C0-3. Connect (dating) 18+ gate (decision pending): sign-in alone
      does not stop a 15-year-old with an account. Plus 16+ attestation at
      signup (Karl's minimum age).
- [ ] C0-4. Account deletion fixes + data export (or drop the promise).
- [ ] C0-5. Terms "nothing to buy" vs gift coins / Apple IAP; remove the
      "women-only rooms" claim until it exists.

## F. Remove everything about fees and subscriptions (Karl, 2 Oct)
Karl: "Lets remove anything dealing with a fee or subscription."
Audit: nothing can charge money today (no checkout route, no stripe dep,
no Stripe/Apple env vars). What is left is dead code, price fields, copy.
- [ ] F1. Delete dead leftovers: account-lockout.ts, formatPrice*,
      hasMembershipAccess/isActive, catalog checkout/priceCents, coin-pack
      Stripe helpers, hidePurchaseUI, /membership + /store stubs and the
      /members /pricing redirects, robots /membership-success, sample/
      "Preview" plumbing (stream routes always return sample:false).
- [ ] F2. Remove price fields from UI + API: album/track/release price
      editors (studio + admin), photo "for sale" toggle and price, `price`
      in public release/track JSON. Admin dashboard Orders/Revenue/Stripe
      panels and tier breakdown; admin "membership tier" editor.
- [ ] F3. Rename requireSuperfan/requireArtist → requireAuth,
      isSuperfanOrBetter/isArtistSubscriber → isSignedIn, UpgradePrompt →
      SignInPrompt (mechanical, ~70 call sites, no behavior change).
- [ ] F4. Copy: /privacy Stripe + "purchase confirmations", /account/delete
      "purchase records kept by Stripe", Terms "amount you paid us";
      mobile docs IAP/Stripe/Play Billing sections.
- [ ] F5. Gifts REMOVED entirely (Karl, 2 Oct): gifts, wallet, coin packs,
      GiftPicker, concert gift tray. MM Concert battles switch to audience
      votes: one vote per signed-in member per round.
- [ ] F6. Database DROP (Karl, 2 Oct: "Drop them now"): orders,
      order_items, music_purchases, revenue_splits, split_payouts,
      artist_payouts, photo_gallery_purchases, apple_iap_events, coin_packs,
      wallets, wallet_transactions, gifts, gift_sends (+ RPCs), profile
      columns membership_*/billing_exempt, price columns. ORDER MATTERS:
      back up → merge + deploy the code that stops reading them → confirm
      with list_migrations → apply the drop. Dropping first breaks the live
      site (admin stats, account delete and gifts still query them today).

## Karl's answers (2 Oct, round 2)
- Recording: fix properly. Karl: "I don't want to have to approve
  everyone's files." He won't: the HOST posts or taps "Not now" (deletes).
  Private-until-posted just means unposted files aren't reachable by link.
- Connect: 18+ required.


## Order and size
A1+A2 (~half day), B1+B2 (~half day), C draft (~1 hr). A3 and B3 only on
Karl's yes. One branch per section, one PR each, full `npm run test:unit`
+ tsc + the e2e above before each PR. Migrations: none.

## Karl's answers (2 Oct)
1. B3 live-rooms chip: no.
2. C4 minimum age: 16.

## A review (2 Oct, branch feat/signed-out-teasers)
- `/listen` public teaser (FeatureTeaser, copy only, no audio/member data);
  proxy TEASER_FOR: `/music*` → `/listen`, `/social/messages*` →
  `/platform?reason=chat`; door shows "Sign in to see your messages." from
  `src/lib/doorReason.ts` (allowlisted keys only; `<b>`, `__proto__`,
  `toString` ignored).
- A3 skipped: the proxy is an allowlist on purpose. Letting unknown paths fall
  through to a 404 needs a list of real routes, and any route missing from it
  would render UNGATED for strangers. A drift test would catch it, but trading
  a fail-closed security property for a nicer 404 is the wrong trade.
- Found by screenshot: FeatureTeaser's closing box said "People go on camera
  and on microphone here" on every page incl. Radio. Now a `closing` prop
  (room wording stays the default); Music and Radio pass their own.
- Also fixed: all four room teasers said signup needs "a mobile number" —
  dropped 10 Sep (email + password only).
- Superseded assertion: signup-wall test listed /music and /social/messages as
  "no teaser — meets the door"; both now have destinations (reason in test).
- Verified: signup-wall 89/89, full `npm run test:unit` green, tsc clean,
  e2e/signed-out-teasers.spec.ts 4/4 (390x664, incl. a real tab-bar Chat tap),
  phone screenshots checked by eye. ESLint can't run in this checkout
  (pre-existing config-format error), not introduced here.

## B review (2 Oct, branch feat/door-cards, stacked on #401)
- "Inside Melori" under the form on /platform: MM Spaces (first), MM Cinema,
  The artists. Absolute APP_ORIGIN links like the rest of the door (it is
  also served on melori.org). All three targets are existing public pages;
  no data fetching, no member data. No live-room count (Karl: no).
- Form position unchanged: cards render after "Forgot your password?".
- Verified: tsc clean, full `npm run test:unit` green, e2e
  signed-out-teasers 5/5 (new test: 3 cards, Spaces first, hrefs, cards
  below the signup button), before/after screenshots at 390 and 1280.
- Lighthouse not run (no Chrome DevTools audit in this sandbox); the cards
  are plain links with headings and aria-hidden icons.

---

# MM Spaces redesign + room separation, 2 Oct 2026

Karl: "make it similar and fix the current issues", same purple/teal look as
the Cinema prototype, and Spaces and Cinema "not connected in any way" (he
chose: separate code, same colors; shared plumbing stays).

Audit before (realistic room: host, 2 speakers, 43 listeners, 1 raised hand,
390px phone): ~240px of visible room; 2,160px participant list; raised hands
below every listener; duplicate speaker list; chat overlay with no history or
delete; follow "+" on people already followed; mods had no UI; Report was an
alert(); reminders never sent; "followed" hand-raise mode was a TODO.

## Done
- [x] Separate code: `spaces/SpacesRoomScreen.tsx` (new) and
      `cinema/CinemaRoomScreen.tsx` (was the shared rooms/RoomScreen.tsx, now
      Cinema-only). Spaces' own SpacesStage / SpacesListeners / SpacesChat /
      useSpaceChat / spacesRoom / spacesAvatar / spacesRoomRoute; Cinema's own
      cinemaAvatar. `scripts/spaces-room.test.ts` fails if either imports the
      other. Old StageGrid + RoomCommentOverlay deleted.
- [x] Spaces layout: one-line header (LIVE, title, head count), stage with
      live speaking rings (loudness added to livekitClient), listeners strip
      with "See all", persistent chat, dock (Leave quietly, hands queue,
      reactions, mic / hand). App header + tab bar hidden inside a room.
- [x] Stage cap: host + 8 speakers, server-side (409). Nobody but the host
      joins on stage (tier auto-seat bypassed the cap).
- [x] One person sheet: follow/unfollow, react, and stage tools for host AND
      moderators; host-only make-moderator and remove-and-ban.
- [x] Follow state loaded in one query (Spaces) / host follow loaded (Cinema).
- [x] Report: room + chat line, both screens; report API takes `space` and
      `space_chat` and emails Karl.
- [x] Reminders: `/api/cron/space-reminders` every 5 min, emails once when a
      room goes live or starts within 10 min; respects email opt-out.
- [x] "Followed" hand-raise mode works (route checks follows host -> caller).
- [x] Prototype colors on both rooms: colored initials, purple host ring,
      teal speaking rings, red LIVE chip, purple buttons. Gold removed from
      the Cinema room (screen, picker, seats, chat).

## Review
- `tsc --noEmit` clean; full `npm run test:unit` green (new spaces-room
  suite 44 checks; superseded assertions carry their reason).
- Browser: spaces-room 4/4, spaces-mobile-layout 14/14, cinema 4/4 (phone +
  desktop).
- Not done: the Cinema listing/create pages keep their gold look; pinned
  link; co-host role; reconnect-keeps-seat.

# Cinema podcast room + Spaces parity, 1 Oct 2026

Goal: Cinema = shared screen on top, 3 audio-only seats below (host + 2),
persistent chat in the bottom space, Clubhouse-style dock. Prototype:
the "MM Cinema Podcast Room" artifact.

## Phase 1: Cinema room (one PR) — approved by Karl 1 Oct, built
- [x] Camera removed from Cinema: no toggle, no live-box dialog, no slot
      fetch/realtime, `autoEnableCamera: false`. `cinema-camera-slot` route +
      migration 057 left dormant (no DB change).
- [x] `CinemaStage` → 3 audio seats (avatar, LiveKit volume ring, mute badge,
      open seat). Seating rule in `src/lib/cinemaStage.ts`.
- [x] Mic for anyone on stage; raise hand for listeners (both were `!isCinema`).
- [x] Hands queue sheet (host + mods), seat tap → host moderation sheet,
      Stage cap 3 enforced server-side (participants route → 409).
      Tier no longer auto-seats artists/superfans in Cinema.
- [x] Persistent chat panel under the listeners, composer inside it;
      5-line fading overlay + its CSS deleted.
- [x] Chat moderation: DELETE `/comments/[commentId]` (host / mod / author),
      realtime DELETE drops the line everywhere; banned users get 403 on POST.
- [x] "Remove and ban from this room" in the host sheet (route had `ban` already).
- [x] Dock: Leave quietly bottom-left; host gets hand-off vs end-for-everyone.
- [x] Tests: `scripts/cinema-stage.test.ts` (30 checks, in test:unit);
      superseded camera-era assertions in `cinema-server-invariants` with
      reasons; `e2e/cinema-stable-room.spec.ts` rewritten (4/4 pass, mobile +
      desktop).

## Phase 2: Spaces gaps vs Clubhouse (separate PRs)
- [ ] Chat moderation: host/mod delete, ban check on POST, report.
- [ ] Real Report flow (replace the `alert()` placebo) → reports table.
- [ ] Ban UI reachable from the participant sheet (037_space_bans exists).
- [ ] Reminder delivery cron for `space_reminders` (never sent today).
- [ ] Pinned link (host sets, shows above chat).
- [ ] Co-host role UI + host hand-off on leave.
- [ ] Reconnect keeps your seat; "followed" hand-raise mode TODO; seed
      follow state.

## Review
- `tsc --noEmit` clean; full `npm run test:unit` green; Cinema e2e 4/4 green
  locally (Chromium 1194 via executablePath; repo config untouched).
- The e2e caught a real bug before Karl did: on a 664px-tall phone the chat
  was squeezed to ~30px. Fixed by clamping the screen to 28dvh, dropping the
  Cinema drag pills, and putting the listener count + circles on one line.
- Not done here (Phase 2): Report flow, reminder cron, pinned link, co-host
  UI, reconnect-keeps-seat, followed hand-raise mode.

# Site health sweep, 24 Sep 2026

Five issues from a live read-only audit of melorimusic.org. No reset or
redeploy was needed: production was already on the latest commit.

- [x] **#1 Moderation restored.** Cause: `CLOUDFLARE_AI_TOKEN` in Vercel was
      never a working Workers AI token. The 31 Aug value got 401 / 10000, and
      `CLOUDFLARE_ACCOUNT_ID` was also wrong. Karl corrected the account ID and
      set a new Workers AI token ("Melori moderation FINAL", Read + Edit).
      /api/health reports `cloudflare_ai_moderation: healthy` ("token
      accepted") on 24 Sep, 23:50 UTC. PR #396 now normalises both values and
      names paste mistakes in the health output.
- [x] **#2 Marketing aliases.** /signup, /sign-up, /join, /pricing →
      /register; /contact → /support. The signup wall stays as Karl decided
      on 7 Sep. No paid tiers, so "pricing" means free signup.
- [x] **#3 Sitemap** lists /mission instead of /about, which is a 308.
- [x] **#4 Health check sees the stack.** Added Supabase (auth + rest),
      Cloudflare Workers AI (model listing, no inference cost), LiveKit and
      Resend checks. The scheduled run (CRON_SECRET) emails Karl when anything
      is unhealthy. Cron now runs every 6h instead of daily.
      `npm run test:health` has 26 checks and is in test:unit.
- [x] **#5 DB performance.** Migration 085 applied to production: 71 RLS
      policies wrapped as InitPlans, and 3 duplicate indexes dropped.
      Verified: still 170 policies, identical shape md5 and identical
      normalised logic md5, 0 bare calls left. The advisor no longer reports
      auth_rls_initplan or duplicate_index.
      Not done, by Karl's choice: play-counter lockdown, and merging the 172
      overlapping permissive policies.

## Review

- Full `npm run test:unit` passes and `tsc --noEmit` is clean.
- Left alone on purpose: `is_conversation_member(uuid)` is flagged by the
  advisor, but it is the caller-only helper from 082 that the DM policies
  need.
- Still open: four `_backup_*` tables in `public` (from 5–6 Sep). They are
  not reachable by anon or authenticated. Drop them once Karl confirms they
  are no longer needed.

# Apple In-App Purchase — Melori Music iOS 1.0.2

Guideline 3.1.1. PR #339 made commerce unreachable in the wrapper; it did not
work, because the leak was never a route. This branch fixes what actually
leaked and settles the music question.

## Done on this branch

- [x] Commerce affordances: every price and purchase CTA outside a
      proxy-blocked route carries `data-native-hide`, so the pre-paint CSS in
      `native-app.css` removes it inside the wrapper.
      `scripts/native-commerce-affordances.test.ts` is generative and fails on
      any new one — it reproduced all eight live leaks before the fix.
- [x] Music and photo downloads are web-only — `/music/success`,
      `/gallery/purchase`, `/download-success` and the two signed-URL download
      APIs are refused for native requests. No IAP for music, so Stripe Connect
      artist payouts are untouched.
- [x] Snappd is a real tier: `classifyPrice()` maps 1499/14999,
      `membership.ts` grants it studio + gallery access, and migration 069 lets
      `profiles.role` hold it. Applied to production and verified. No backfill
      — confirmed nobody had bought it while the door was open.

## Confirmed in App Store Connect, 2 Sep 2026

- [x] iOS 1.0.2 build 21 is **Rejected**, submission 6c0eeca5, two 3.1.1
      findings: donations via a non-IAP mechanism, and the app accessing music
      purchased outside the app that is not purchasable via IAP (citing
      3.1.3(b)).
- [x] Paid Applications Agreement **Active**, US bank account **Active**,
      W-9 **Active**. IAP products can be created whenever they are wanted.
- [x] App Store Small Business Program enrollment submitted (15% rate).

## Follow-up branch — the Apple IAP server rail

Built and tested but held out of this branch: it adds a dependency
(`@apple/app-store-server-library`) and therefore a `package-lock.json`
update. Land it with a normal `git push` after an `npm install`.

- [ ] Migration `068_apple_iap.sql` — already APPLIED to production; the file
      still needs to land in the repo so the folder matches the ledger.
- [ ] `src/lib/iap-apple.ts` — JWS verification, explicit product→tier map
      with no amount fallback.
- [ ] `src/app/api/iap/apple/notifications/route.ts` — ASSN v2 endpoint
      mirroring `/api/members/stripe-webhook`.
- [ ] `appleCoinPackCreditReference()` in `src/lib/gifting.ts`.
- [ ] `scripts/apple-iap.test.ts` (43 checks) + its `test:unit` entry.

## Next — not started

- [ ] Reply to App Review requesting bug-fix approval of 1.0.2. Only after the
      browser sweep is re-run against production and the leaked strings are
      confirmed gone.
- [ ] Un-gate physical goods. Guideline 3.1.5(a) *requires* merch and photo
      bookings to use non-IAP payment, so `/store`, `/cart`, `/checkout` and
      `/book` should come out of `BLOCKED_PAGE_PREFIXES` and run on Stripe
      inside the app.
- [ ] Capacitor StoreKit plugin + native purchase/restore flow. Must come from
      npm: `ios/` and `android/` are git-ignored and regenerated.
- [ ] `appAccountToken` must be set to the signed-in Supabase user id on every
      purchase. Without it a consumable cannot be attributed to a wallet —
      Apple sends no email.
- [ ] Sandbox end-to-end: purchase, renewal, refund, restore, replay.

---

# Click-to-replace cover art (studio_tracks) — branch `cover-click-to-replace`

- [x] `src/lib/cover-url.ts` — pure helpers: parse a `covers` public URL to its
      storage path; validate (project host, `covers` bucket, no traversal,
      optional `studio/<ownerId>/` scope).
- [x] `src/lib/studio-covers.ts` — best-effort delete of the old cover ONLY when
      no studio_tracks / studio_albums / releases / artists row still points at
      it (the Relaunch album shares one cover across 14 tracks).
- [x] Studio: GET /api/studio/tracks selects `cover_url`; PATCH
      /api/studio/track/[id] accepts an owner-scoped `cover_url`.
- [x] Studio TrackList: real cover tile, click → pick image → upload → save.
- [x] Admin: PATCH /api/admin/studio-tracks/[id] accepts any `covers` URL;
      /admin/uploads cover tile is click-to-replace.
- [x] Fix the misleading "owner or admin" comment in the studio PATCH route.
- [x] `scripts/cover-url.test.ts` + `test:cover-url` in `test:unit`; run the
      whole unit suite, `tsc --noEmit`, `next lint`.

## Review
- Unit suite green (all suites incl. new `test:cover-url`, 36 checks); `tsc --noEmit` clean.
- `next build` could not run in the sandbox (Google Fonts fetch blocked) — the
  Vercel preview build is the compile check. Manually test on the preview:
  Studio → click a cover → pick image; /admin/uploads → same.
- Shared covers (Relaunch album) are kept on replace AND on track delete
  (both DELETE routes used to remove the cover unconditionally, which would
  have wiped the album art for every other track); only unreferenced objects
  are deleted.

---

# Messages Phase 0 — lock down DMs before groups (branch `fix/messages-phase0`)

Context: GroupMe-style groups are the next build. Before groups widen who holds
a conversation id, close what was found in the 2026-10-06 audit. No gifting in
Messages (Karl, 2026-10-06).

- [x] Proved on prod (rolled-back probe): any signed-in member could add
      themselves to any conversation and read its history.
- [x] 090 (was 086): drop all client write policies on conversations /
      conversation_members / messages; revoke writes from anon+authenticated.
      Every legit write is already service-role.
- [x] 090: typing + call signalling move to PRIVATE realtime channels
      (`dm_channels_*` policies on realtime.messages); client joins with
      `private: true`.
- [x] Deleting a message clears its text (route + DB trigger).
- [x] Thread opens on the newest 50 with "Load earlier messages" (was oldest 100).
- [x] Inbox uses `dm_inbox_summary` RPC instead of embedding every message.
- [x] Header shows real presence from last_seen_at (was hardcoded "Active now").
- [x] Durable DB-backed send + conversation-start limits (`src/lib/messagingLimits.ts`).
- [x] `_backup_*` tables: RLS enabled (data untouched).
- [x] `scripts/messaging-phase0.test.ts` in `test:unit`; full suite green, tsc clean.
- [x] Applied to prod 2026-10-06 via the SQL Editor (ledger 20261006150000,
      renamed 090_lockdown_messaging_writes). Supabase MCP apply_migration hung
      on the DROP/REVOKE approval four times; the SQL Editor path worked.
- [x] Post-apply probe (rolled back): outsider self-insert, row swap and direct
      post all `permission denied`; outsider refused the typing channel.
- [ ] After merge, on the Vercel preview/prod: two accounts in one DM — typing
      dots show, a call connects, delete clears text, inbox loads.
- [ ] Baseline doc of the live messaging schema (090 has landed).

# Melori Radio — Shows row + talking live radio (branch `feat/radio-shows-and-hosts`)

Karl, 2026-11-26: "Both" — a Shows row for the recorded hour-long shows, and
the live radio talking between records.

- [x] `studio_tracks.type = 'show'` = a recorded show part (no CHECK on type;
      no migration). `getRadioPool` leaves shows out of the shuffle.
- [x] `getRadioShows()` + `GET /api/radio/shows` (sign-in, like the pool).
- [x] Radio page: fourth tab "Shows" — one card per show (grouped by album),
      parts play in order through `playQueue` (not the shuffling radio).
- [x] Hosts: `src/lib/radioHosts.ts` slips voice entries into the rotation —
      artist intro before any song that has one, station ID every 3 songs.
      Clips in `public/radio/voice`, mapping in `public/radio/hosts.json`
      (39 intros → 53 track keys, 8 station IDs).
- [x] PlayerProvider: `sourceType: "voice"` plays its static `src`, never
      counts a play, never persists; For You / All Tracks / homepage talk,
      saved playlists and shows don't.
- [x] `scripts/radio-hosts.test.ts` in `test:unit`; tsc clean.
- [ ] Karl uploads Show 2 Hour 1–3 in Studio, album "Melori Radio Show 2";
      then `update studio_tracks set type='show' where album='Melori Radio Show 2'`.
- [ ] After merge: on prod, tune All Tracks — a station ID within 3 songs,
      an intro before a mapped song (e.g. Before I React), Next names a song.
- [ ] Next phase: generate an intro automatically when a new song is
      published (voice model + storage upload server-side).

# Studio "Show" upload + Music Shows tab (branch `feat/studio-show-upload`)

Karl, 2026-11-26: Show 2 went up as drafts under "Multi" / "Karl Ray an Jade"
and had to be fixed by hand. "Fix it so we don't create an issue."

- [x] Studio uploader: admin-only "This is a Melori Radio show" box — show
      name required, artist defaults to "Karl Ray & Jade", publishes straight
      to the Shows tabs; duration measured in the browser for every upload.
- [x] `/api/studio/tracks` POST: `type` decided by `resolveStudioTrackType`
      (show = admin + show name only; was written straight from the body, so
      any artist could have posted into Shows).
- [x] Music catalog: Music / Shows tabs; show albums and show tracks are
      marked `isShow` and kept off the Music grid.
- [x] Tests in `scripts/radio-hosts.test.ts`; full `test:unit` green; tsc clean.

# Shows free on the door + one link per show (branch `feat/public-shows`)

Karl, 2026-11-26: "have the shows on the sign in page for free... remove the
individual songs from there and add the shows... separate links for the shows."

- [x] `/api/shows` (public list) + `/api/shows/[id]/stream` (public, signs only
      a published clean type='show' row). Songs keep the 401.
- [x] `/shows` and `/shows/<slug>` public pages (OG cover for sharing,
      `?hour=N`), added to the proxy's public paths.
- [x] Door: `DoorShowsStrip` replaces the 30-second song previews
      (`DoorListenStrip` removed). Nothing autoplays.
- [x] Radio Shows tab links each show to its page.
- [ ] Watch Supabase egress: a full hour is ~45–62 MB per listener.

# Biometric privacy safeguards (branch `feat/biometric-privacy-safeguards`)

Karl, 2026-12-03: "If I need a safe guard, let's get it in place now" (after
learning why AI apps block Illinois — BIPA).

- [x] Audit: Melori captures no biometric identifiers (docs/biometric-privacy.md).
- [x] /privacy: "Biometric information" section + BIPA commitments; date bumped.
- [x] `scripts/biometric-guard.test.ts` in `test:unit` — fails on face/voice-ID
      packages, FaceDetector, Rekognition faces, speaker ID/diarization, user
      voice cloning, LiveKit agents, or the privacy section disappearing.
      Proven to catch a planted `new FaceDetector()`.
- [x] Jade (ElevenLabs): greeting now discloses AI + recording (Illinois
      all-party consent), first message can't be talked over; call retention
      30 days (was unlimited). Done in ElevenLabs, not this repo.
- [x] Full `test:unit` green; tsc clean.
# In-app feedback + star ratings (branch `feat/in-app-feedback`)

Karl, 2026-12-03: "share the app and ask people to review it and leave
comments on the app itself" → "Go get it done for me".

- [x] Found: public.feedback was never created in prod (006 unapplied), so the
      /karlray "Help us improve" form has 500'd since it shipped.
- [x] Migration 109_feedback_ratings: creates/widens public.feedback (rating,
      platform, page, user_id, status; name/email/comment optional). RLS on, no
      client policies.
- [x] /feedback public page (stars + comment + optional email), platform
      auto-detected; /api/feedback reuses the old anti-spam, emails admin inbox.
- [x] /admin/feedback (average, unread, read/archive, copy share link) + admin
      sidebar link; Settings "Rate Melori"; Android invite email links /feedback.
- [x] scripts/feedback.test.ts (34 checks) in test:unit; full suite green; tsc clean.
- [ ] Apply 109 to production (needs Karl's OK) BEFORE merging the PR.
- [ ] After Play production: add Google Play In-App Review prompt to the app.
# School picture-day photos with family codes (branch `school-photos`)

Karl, 2026-12-23: upload each child's photos to their own folder, mark which
ones are available, parents use a code; back up live while shooting (card,
computer, Melori).

- [x] Migration 122: school_albums + school_photos, RLS on, no client policies.
      All files, previews included, in the PRIVATE gallery-originals bucket.
- [x] /studio/school-photos (admin only): upload a sorted folder, mark
      hidden/proof/download, print code slips, replace with an edited photo,
      turn a code off, new code, delete.
- [x] /studio/school-photos/live: watches the EOS Utility folder, reads student
      cards, uploads each JPEG, retries after an internet drop, moves photos when
      a missed card is fixed.
- [x] /photos (public): code → proofs + clean downloads. Signed 12-hour cookie.
- [x] Fix: gallery password cookie never reached /api/gallery downloads.
- [x] Tested end to end against real Postgres + PostgREST (storage/auth mocked).
- [ ] Apply 122 to production (needs Karl's OK) BEFORE merging the PR.
- [ ] Test with Karl's Canon + EOS Utility before a real picture day.

# Get members to dress up their page (branch `member-welcome`)

Karl, 2026-12-27: members don't know they have a page or that Melori is more
than music; send new members a "found your new home" message; the Add button
should say "Add your profile picture and bio here".

- [x] Welcome-home email ~10 minutes after sign-up (cron + migration 125).
- [x] Add button on your own page; the edit window repeats the prompt.
- [x] /social/profile?edit=1 opens the edit window (email links).
- [x] Google sign-ups now see their own page once too (their Google photo
      had counted as "set up").
- [ ] Apply 125 to production (needs Karl's OK) BEFORE merging the PR.

# Book pages say what each book is, in search words (branch `seo/book-search-subjects`)

Karl, 2026-12-29: make the changes that help his books show up in searches.

- [x] `subject` on every book in src/lib/books.ts, shown on its page, in the
      page title and in the schema.org data.
- [x] The Melori Band Coloring Book is live on KDP, so it links out (B0HY6CSTQ7).
- [x] scripts/book-pages.test.ts checks every live book has its own subject.
- [ ] Merge needs Karl's OK.
