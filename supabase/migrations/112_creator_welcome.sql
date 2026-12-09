-- 112_creator_welcome
--
-- Creator kit welcome email (Karl, 8 Dec 2026): every new artist gets a QR
-- code and a welcome message by email. The cron /api/cron/creator-welcome
-- emails each published artist once and records it here.
--
-- Server-only: RLS on, no client policies, clients revoked. Only the service
-- role (the cron) reads or writes it.
--
-- Seed: every artist already published when this runs is marked as handled,
-- except Norwood G (artist 39), who joined on 8 Dec 2026 and should get the
-- first automatic welcome. That keeps Karl's own artist pages (Kaiel R,
-- Gloria Joy Rivers, SHADAI, RAH and the rest) from being emailed. J-Hop
-- (artist 38) gets his welcome sent by hand and is seeded as handled.

create table if not exists public.creator_welcome_sent (
  artist_id integer primary key references public.artists(id) on delete cascade,
  sent_at timestamptz not null default now(),
  email_id text,
  note text
);

alter table public.creator_welcome_sent enable row level security;
revoke all on public.creator_welcome_sent from anon, authenticated;

-- Published artists still owed a welcome, oldest first. Done in SQL so the
-- cron never depends on how many rows a client query returns (Supabase caps
-- a select at 1,000 rows by default).
create or replace function public.creator_welcome_pending(p_limit int default 20)
returns table (id integer, name text, slug text, profile_id uuid)
language sql
stable
security definer
set search_path = public
as $$
  select a.id, a.name, a.slug, a.profile_id
    from public.artists a
   where a.is_published = true
     and a.profile_id is not null
     and not exists (select 1 from public.creator_welcome_sent s where s.artist_id = a.id)
   order by a.id
   limit greatest(1, least(coalesce(p_limit, 20), 100));
$$;

revoke all on function public.creator_welcome_pending(int) from public, anon, authenticated;
grant execute on function public.creator_welcome_pending(int) to service_role;

insert into public.creator_welcome_sent (artist_id, note)
select a.id, 'seeded at launch'
  from public.artists a
 where a.is_published = true
   and a.id <> 39
on conflict do nothing;
