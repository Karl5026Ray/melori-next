-- 120_melori_brain
--
-- Melori Brain (Karl, 18 Dec 2026): "having the knowledge is good" — one place
-- that holds checked facts about Melori, keeps itself current, and answers
-- questions only from what is verified. No paid AI: answers come straight
-- from these rows ("money is not flowing", so v1 costs nothing to run).
--
-- Two kinds of fact:
--   origin = 'catalog_sync'  Copied nightly from the live catalog (published
--                            artists, releases, songs, studio albums, photo
--                            services, upcoming MM Talent events). The site
--                            itself is the source, so these are 'verified'
--                            the moment they sync, and 'retired' when the
--                            source row is unpublished or deleted.
--   origin = 'manual'        Typed in by Karl on /admin/brain. They start
--                            'pending' and are only served once he taps
--                            Verify. A verified manual fact not re-checked
--                            for 180 days goes 'stale' and drops out of
--                            answers until he confirms it again.
--
-- status 'hidden' is Karl's off switch for a synced fact: the nightly sync
-- never overrides it.
--
-- Questions nobody could answer are logged in brain_questions (deduplicated,
-- with a count) so Karl sees what people actually ask.
--
-- Who reads/writes: only our API (service role). RLS on, no client policies
-- (tasks/lessons.md, "A client write policy on a server-only table is pure
-- attack surface").

create table if not exists public.brain_facts (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('artist','release','song','event','service','platform','faq')),
  title text not null check (char_length(title) between 1 and 200),
  subject text check (subject is null or char_length(subject) <= 200),
  body text not null check (char_length(body) between 1 and 2000),
  url text check (url is null or url ~ '^/[A-Za-z0-9/_.~%-]*$'),
  source_label text not null default 'Melori catalog' check (char_length(source_label) between 1 and 200),
  origin text not null check (origin in ('catalog_sync','manual')),
  source_key text unique,
  status text not null default 'pending' check (status in ('verified','pending','stale','retired','hidden')),
  last_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search tsvector generated always as (
    setweight(to_tsvector('english'::regconfig, coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english'::regconfig, coalesce(subject, '')), 'B') ||
    setweight(to_tsvector('english'::regconfig, coalesce(body, '')), 'C')
  ) stored,
  check (origin = 'manual' or source_key is not null)
);

create index if not exists brain_facts_search_idx on public.brain_facts using gin (search);
create index if not exists brain_facts_title_trgm_idx on public.brain_facts using gin (title extensions.gin_trgm_ops);
create index if not exists brain_facts_status_idx on public.brain_facts (status, origin);

alter table public.brain_facts enable row level security;
revoke all on public.brain_facts from anon, authenticated;

create table if not exists public.brain_questions (
  id uuid primary key default gen_random_uuid(),
  question text not null check (char_length(question) between 1 and 200),
  normalized text not null unique check (char_length(normalized) between 1 and 200),
  answered boolean not null default false,
  ask_count integer not null default 1,
  status text not null default 'new' check (status in ('new','done','ignored')),
  first_asked_at timestamptz not null default now(),
  last_asked_at timestamptz not null default now()
);

create index if not exists brain_questions_open_idx on public.brain_questions (status, answered, ask_count desc);

alter table public.brain_questions enable row level security;
revoke all on public.brain_questions from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Search: verified facts only. Full-text (any word, ranked) plus trigram
-- matching on the title and subject, so "who sings ride the wave" finds the
-- song "Ride The Wave" even though "sings" never appears in the fact.
-- ---------------------------------------------------------------------------
create or replace function public.brain_search(p_query text, p_limit int default 5)
returns table (
  id uuid, kind text, title text, subject text, body text,
  url text, source_label text, last_checked_at timestamptz, score real
)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v text := left(btrim(coalesce(p_query, '')), 200);
  q tsquery;
begin
  if char_length(v) < 2 then
    return;
  end if;
  begin
    q := replace(websearch_to_tsquery('english', v)::text, ' & ', ' | ')::tsquery;
  exception when others then
    q := null;
  end;

  return query
  select f.id, f.kind, f.title, f.subject, f.body, f.url, f.source_label, f.last_checked_at,
         ( coalesce(ts_rank(f.search, q), 0) * 2
           + greatest(word_similarity(f.title, v), word_similarity(coalesce(f.subject, ''), v) * 0.6)
         )::real as score
    from public.brain_facts f
   where f.status = 'verified'
     and ( (q is not null and q::text <> '' and f.search @@ q)
           or word_similarity(f.title, v) >= 0.6
           or word_similarity(coalesce(f.subject, ''), v) >= 0.6 )
   order by score desc, (f.kind = 'artist') desc, f.title
   limit greatest(1, least(coalesce(p_limit, 5), 10));
end;
$$;

-- ---------------------------------------------------------------------------
-- Question log: one row per distinct question, counted.
-- ---------------------------------------------------------------------------
create or replace function public.brain_log_question(p_question text, p_answered boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v text := left(btrim(coalesce(p_question, '')), 200);
  n text := left(btrim(regexp_replace(regexp_replace(lower(v), '[^a-z0-9 ]+', ' ', 'g'), '\s+', ' ', 'g')), 200);
begin
  if n = '' then
    return;
  end if;
  insert into public.brain_questions (question, normalized, answered)
  values (v, n, coalesce(p_answered, false))
  on conflict (normalized) do update
     set ask_count = public.brain_questions.ask_count + 1,
         last_asked_at = now(),
         answered = excluded.answered,
         -- A question Karl marked done comes back if it still has no answer.
         status = case
                    when public.brain_questions.status = 'done' and not excluded.answered then 'new'
                    else public.brain_questions.status
                  end;
end;
$$;

-- ---------------------------------------------------------------------------
-- Nightly sync from the live catalog. Only published, public things.
-- ---------------------------------------------------------------------------
create or replace function public.brain_sync_catalog()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_run timestamptz := clock_timestamp();
  v_synced int := 0;
  v_rows int;
  v_retired int;
  v_stale int;
begin
  -- Shared upsert: synced facts are verified unless Karl hid them.
  create temporary table if not exists _brain_incoming (
    source_key text primary key, kind text, title text, subject text, body text, url text, source_label text
  ) on commit drop;
  truncate _brain_incoming;

  -- Artists with something to say about them: a real bio, a published
  -- release, or a published song. Admin notes in bios are never copied
  -- (tasks/lessons.md, the SEO cron published "Comp/verified test artist
  -- account" once).
  insert into _brain_incoming
  select 'artist:' || a.id, 'artist', a.name, a.name,
         case
           when char_length(btrim(coalesce(a.bio, ''))) >= 40
                and a.bio !~* '(test|comp|placeholder)[^.]{0,40}account'
             then left(btrim(a.bio), 1500)
           else a.name || ' is an artist on Melori.'
         end
         || case when rel.n > 0 then ' Releases on Melori: ' || rel.n || '.' else '' end,
         '/artists/' || a.slug, 'Melori artist page'
    from public.artists a
    left join lateral (
      select count(*) as n from public.releases r where r.artist_id = a.id and r.is_published
    ) rel on true
   where a.is_published
     and a.slug is not null
     and ( char_length(btrim(coalesce(a.bio, ''))) >= 40
           or rel.n > 0
           or exists (select 1 from public.studio_tracks s
                       where s.profile_id = a.profile_id and s.status = 'published'
                         and coalesce(s.type, '') <> 'show') )
     and coalesce(a.bio, '') !~* '(test|comp|placeholder)[^.]{0,40}account';

  -- Releases (albums, singles, EPs).
  insert into _brain_incoming
  select 'release:' || r.id, 'release', r.title, a.name,
         r.title || ' is ' ||
         case lower(coalesce(r.release_type, ''))
           when 'album' then 'an album' when 'ep' then 'an EP' when 'single' then 'a single'
           else 'a release' end
         || ' by ' || a.name || ' on Melori'
         || coalesce(', released ' || to_char(r.release_date, 'FMMonth FMDD, YYYY'), '') || '.'
         || coalesce(' ' || nullif(left(btrim(r.description), 400), ''), ''),
         '/albums/' || r.slug, 'Melori album page'
    from public.releases r
    join public.artists a on a.id = r.artist_id and a.is_published
   where r.is_published and r.slug is not null;

  -- Songs on those releases (with credits when the artist entered them).
  insert into _brain_incoming
  select 'track:' || t.id, 'song', t.title, a.name,
         '"' || t.title || '" is a song by ' || a.name || ' from the '
         || coalesce(nullif(lower(r.release_type), ''), 'release') || ' ' || r.title || '.'
         || coalesce(' Credits: ' || nullif(left(btrim(t.credits_text), 400), '') || '.', ''),
         '/albums/' || r.slug, 'Melori album page'
    from public.tracks t
    join public.releases r on r.id = t.release_id and r.is_published and r.slug is not null
    join public.artists a on a.id = r.artist_id and a.is_published
   where t.is_published
     and coalesce(t.moderation_status, 'clean') = 'clean'
  on conflict (source_key) do nothing;

  -- Studio albums with at least one published song (radio shows excluded).
  insert into _brain_incoming
  select 'studio_album:' || sa.id, 'release', sa.title, st.artist,
         sa.title || ' is an album by ' || st.artist || ' on Melori with '
         || st.n || case when st.n = 1 then ' song.' else ' songs.' end
         || coalesce(' ' || nullif(left(btrim(sa.description), 400), ''), ''),
         '/music/album/' || sa.slug, 'Melori album page'
    from public.studio_albums sa
    join lateral (
      select count(*) as n, mode() within group (order by s.artist) as artist
        from public.studio_tracks s
       where s.album = sa.title and s.profile_id = sa.profile_id
         and s.status = 'published' and coalesce(s.type, '') <> 'show'
         and coalesce(s.moderation_status, 'clean') = 'clean'
    ) st on st.n > 0 and st.artist is not null
   where sa.slug is not null;

  -- Studio songs.
  insert into _brain_incoming
  select 'studio_track:' || s.id, 'song', s.title, s.artist,
         '"' || s.title || '" is a song by ' || s.artist
         || coalesce(' from the album ' || nullif(btrim(s.album), ''), '')
         || coalesce(', released ' || to_char(s.release_date, 'FMMonth FMDD, YYYY'), '') || '.',
         case when sa.slug is not null then '/music/album/' || sa.slug end,
         'Melori catalog'
    from public.studio_tracks s
    left join public.studio_albums sa on sa.title = s.album and sa.profile_id = s.profile_id
   where s.status = 'published'
     and coalesce(s.type, '') <> 'show'
     and coalesce(s.moderation_status, 'clean') = 'clean'
     and nullif(btrim(s.artist), '') is not null
  on conflict (source_key) do nothing;

  -- Photography services and their listed prices.
  insert into _brain_incoming
  select 'photo_service:' || p.id, 'service', p.name, 'Photography',
         p.name || coalesce(': ' || nullif(rtrim(left(btrim(p.description), 600), '. '), ''), '') || '.'
         || case when p.price_cents > 0
                 then ' Listed at $' || to_char(p.price_cents / 100.0, 'FM999,990.00') || '.'
                 else '' end
         || ' Book at melorimusic.org/photography.',
         '/photography', 'Melori photography booking page'
    from public.photo_services p
   where p.is_active;

  -- Upcoming MM Talent events.
  insert into _brain_incoming
  select 'talent_drop:' || d.id, 'event', d.title, coalesce(pr.display_name, pr.username),
         d.title || ' on ' || to_char(d.event_date, 'FMDay, FMMonth FMDD, YYYY')
         || coalesce(' at ' || nullif(btrim(d.event_time), ''), '')
         || coalesce(', ' || nullif(btrim(d.venue), ''), '')
         || coalesce(', ' || nullif(btrim(d.city), ''), '') || '.'
         || coalesce(' ' || nullif(left(btrim(d.body), 400), ''), ''),
         '/social/talent', 'MM Talent'
    from public.talent_drops d
    left join public.profiles pr on pr.id = d.author_id
   where d.kind = 'event'
     and d.event_date >= (now() at time zone 'America/Chicago')::date
     and (d.expires_at is null or d.expires_at > now());

  insert into public.brain_facts as f
         (source_key, kind, title, subject, body, url, source_label, origin, status, last_checked_at, updated_at)
  select i.source_key, i.kind, left(i.title, 200), left(i.subject, 200), left(i.body, 2000),
         i.url, i.source_label, 'catalog_sync', 'verified', v_run, v_run
    from _brain_incoming i
   where nullif(btrim(i.title), '') is not null and nullif(btrim(i.body), '') is not null
  on conflict (source_key) do update
     set kind = excluded.kind,
         title = excluded.title,
         subject = excluded.subject,
         body = excluded.body,
         url = excluded.url,
         source_label = excluded.source_label,
         status = case when f.status = 'hidden' then 'hidden' else 'verified' end,
         last_checked_at = v_run,
         updated_at = case when (f.title, f.subject, f.body, f.url) is distinct from
                                (excluded.title, excluded.subject, excluded.body, excluded.url)
                           then v_run else f.updated_at end;
  get diagnostics v_synced = row_count;

  -- Anything synced before but not seen tonight was unpublished or deleted.
  update public.brain_facts
     set status = 'retired', updated_at = v_run
   where origin = 'catalog_sync'
     and status in ('verified', 'stale')
     and (last_checked_at is null or last_checked_at < v_run);
  get diagnostics v_retired = row_count;

  -- Manual facts Karl has not re-confirmed in 180 days.
  update public.brain_facts
     set status = 'stale', updated_at = v_run
   where origin = 'manual'
     and status = 'verified'
     and last_checked_at < v_run - interval '180 days';
  get diagnostics v_stale = row_count;

  return jsonb_build_object('synced', v_synced, 'retired', v_retired, 'stale', v_stale, 'ran_at', v_run);
end;
$$;

revoke all on function public.brain_search(text, int) from public, anon, authenticated;
revoke all on function public.brain_log_question(text, boolean) from public, anon, authenticated;
revoke all on function public.brain_sync_catalog() from public, anon, authenticated;
grant execute on function public.brain_search(text, int) to service_role;
grant execute on function public.brain_log_question(text, boolean) to service_role;
grant execute on function public.brain_sync_catalog() to service_role;

-- Facts Karl has told us, waiting for his Verify tap on /admin/brain.
insert into public.brain_facts (kind, title, subject, body, url, source_label, origin, status)
select v.* from (values
  ('platform', 'What is Melori?', 'Melori',
   'Melori (melorimusic.org) is a creator platform for independent musicians, photographers, storytellers and podcasters.',
   '/mission', 'Karl Ray, founder', 'manual', 'pending'),
  ('platform', 'Who founded Melori?', 'Karl Ray',
   'Melori was founded by Karl Ray, a Chicago producer, songwriter, author and photographer.',
   '/artists/karl-ray', 'Karl Ray, founder', 'manual', 'pending'),
  ('event', 'Melori Mondays', 'Melori',
   'Melori Mondays is a weekly live DJ set in MM Spaces, Mondays at 7pm Central, playing music from Karl Ray and Melori artists.',
   '/spaces', 'Karl Ray, founder', 'manual', 'pending'),
  ('faq', 'Melori Radio Show', 'Melori Radio',
   'The Melori Radio Show is free to play with no account needed.',
   '/shows', 'Karl Ray, founder', 'manual', 'pending'),
  ('faq', 'Which songs does Karl Ray sing?', 'Karl Ray',
   'Karl Ray sings RELAUNCH, "It Is Process" and "Right Love, Right Life". "Emotional Bath" and "God Is Always With Me" were written by Karl Ray, not sung by him.',
   '/artists/karl-ray', 'Karl Ray, founder', 'manual', 'pending'),
  ('faq', 'How do I contact Melori?', 'Melori',
   'Email support@melorimusic.org.',
   '/support', 'Karl Ray, founder', 'manual', 'pending')
) as v(kind, title, subject, body, url, source_label, origin, status)
where not exists (select 1 from public.brain_facts where origin = 'manual');

-- Nightly at 09:17 UTC: 3:17am Chicago in winter, 4:17am in summer.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'brain-nightly-sync') then
    perform cron.unschedule('brain-nightly-sync');
  end if;
  perform cron.schedule('brain-nightly-sync', '17 9 * * *', 'select public.brain_sync_catalog();');
end;
$$;
