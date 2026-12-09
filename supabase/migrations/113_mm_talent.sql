-- 113: MM Talent — creator role badges + The Drop.
--
-- Karl, 9 Dec 2026: every member is already approved; a badge only shows what
-- you do. Picking a badge is what opens The Drop (new songs, event flyers, new
-- videos). No approval queue and no "verified" mark.
--
-- The allowed ids below MUST match CREATIVE_ROLES in src/lib/creativeRoles.ts
-- (scripts/mm-talent.test.ts compares the two).

-- 1. Roles on the profile: up to two, from a fixed list.
alter table public.profiles
  add column if not exists creative_roles text[] not null default '{}'::text[];

alter table public.profiles
  drop constraint if exists profiles_creative_roles_check;
alter table public.profiles
  add constraint profiles_creative_roles_check check (
    cardinality(creative_roles) <= 2
    and creative_roles <@ array[
      'singer','rapper','dancer','actor','dj',
      'model','photographer','videographer',
      'producer','writer'
    ]::text[]
  );

create index if not exists idx_profiles_creative_roles
  on public.profiles using gin (creative_roles);

-- 2. The Drop. Songs link to a release already on Melori, videos are YouTube
-- links (a video drop also lands in Melori Mirror through social_videos), and
-- only event flyers are uploads. Storage stays near zero.
create table if not exists public.talent_drops (
  id              uuid primary key default gen_random_uuid(),
  author_id       uuid not null references public.profiles(id) on delete cascade,
  kind            text not null check (kind in ('song','event','video')),
  title           text not null check (char_length(title) between 1 and 120),
  body            text check (body is null or char_length(body) <= 500),
  link_url        text,
  youtube_id      text,
  flyer_url       text,
  event_date      date,
  event_time      text check (event_time is null or char_length(event_time) <= 40),
  venue           text check (venue is null or char_length(venue) <= 120),
  city            text check (city is null or char_length(city) <= 80),
  social_video_id uuid references public.social_videos(id) on delete set null,
  created_at      timestamptz not null default now(),
  expires_at      timestamptz not null,
  constraint talent_drops_song_has_link  check (kind <> 'song'  or link_url is not null),
  constraint talent_drops_video_has_yt   check (kind <> 'video' or youtube_id is not null),
  constraint talent_drops_event_complete check (kind <> 'event' or (event_date is not null and flyer_url is not null))
);

-- Events disappear the day after they happen; everything else follows the
-- Mirror's 3-week rule (migration 101).
create or replace function public.set_talent_drop_expiry()
 returns trigger
 language plpgsql
 set search_path to ''
as $function$
begin
  if new.kind = 'event' and new.event_date is not null then
    new.expires_at := (new.event_date + 2)::timestamptz;
  elsif new.expires_at is null then
    new.expires_at := coalesce(new.created_at, now()) + interval '21 days';
  end if;
  return new;
end;
$function$;

drop trigger if exists trg_talent_drops_expiry on public.talent_drops;
create trigger trg_talent_drops_expiry
  before insert on public.talent_drops
  for each row execute function public.set_talent_drop_expiry();

create index if not exists idx_talent_drops_live
  on public.talent_drops (expires_at desc, created_at desc);
create index if not exists idx_talent_drops_author
  on public.talent_drops (author_id);
create index if not exists idx_talent_drops_social_video
  on public.talent_drops (social_video_id);

-- 3. RLS. The API writes with the service role, but the table is safe on its
-- own: anyone signed in reads live drops; you can only add a drop as yourself
-- and only once you hold a badge; you can delete your own.
alter table public.talent_drops enable row level security;

drop policy if exists talent_drops_read_live on public.talent_drops;
create policy talent_drops_read_live on public.talent_drops
  for select to authenticated
  using (expires_at > now());

drop policy if exists talent_drops_insert_badge_holder on public.talent_drops;
create policy talent_drops_insert_badge_holder on public.talent_drops
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and cardinality(p.creative_roles) > 0
    )
  );

drop policy if exists talent_drops_delete_own on public.talent_drops;
create policy talent_drops_delete_own on public.talent_drops
  for delete to authenticated
  using (author_id = (select auth.uid()));
