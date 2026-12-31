-- 124_member_welcome
--
-- "Welcome home" email (Karl, 27 Dec 2026): every new member gets one message
-- shortly after signing up, telling them they have a page and to dress it up.
-- The cron /api/cron/member-welcome sends it once and records it here.
--
-- Server-only: RLS on, no client policies, clients revoked. Only the service
-- role (the cron) reads or writes it.
--
-- Seed: everyone who joined before this was built is marked as handled. They
-- are covered by the one-time member email, not by this one.

create table if not exists public.member_welcome_sent (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  sent_at timestamptz not null default now(),
  email_id text,
  note text
);

alter table public.member_welcome_sent enable row level security;
revoke all on public.member_welcome_sent from anon, authenticated;

-- Members still owed a welcome, oldest first.
--   * 10 minutes old: they get a chance to look around first.
--   * under 7 days old: a long outage never turns into a stale mass email.
create or replace function public.member_welcome_pending(p_limit int default 20)
returns table (user_id uuid, email text, display_name text, username text)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, u.email::text, p.display_name, p.username::text
    from public.profiles p
    join auth.users u on u.id = p.id
   where p.created_at < now() - interval '10 minutes'
     and p.created_at > now() - interval '7 days'
     and p.deleted_at is null
     and coalesce(p.is_internal_test, false) = false
     and p.notifications_email is not false
     and u.email is not null
     and u.email_confirmed_at is not null
     and u.email not ilike '%.test'
     and not exists (select 1 from public.member_welcome_sent s where s.user_id = p.id)
   order by p.created_at
   limit greatest(1, least(coalesce(p_limit, 20), 100));
$$;

revoke all on function public.member_welcome_pending(int) from public, anon, authenticated;
grant execute on function public.member_welcome_pending(int) to service_role;

insert into public.member_welcome_sent (user_id, note)
select p.id, 'seeded at launch'
  from public.profiles p
 where p.created_at < '2026-12-27T10:25:00Z'
on conflict do nothing;
