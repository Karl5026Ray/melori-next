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

insert into public.creator_welcome_sent (artist_id, note)
select a.id, 'seeded at launch'
  from public.artists a
 where a.is_published = true
   and a.id <> 39
on conflict do nothing;
