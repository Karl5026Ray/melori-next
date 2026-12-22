-- 121_managed_accounts
--
-- My Artists (Karl, 22 Dec 2026): "because my artists are ai, I need an easier
-- way to edit their pages and signing into those accounts." One row says which
-- member runs which artist account. The manager signs in once, as themselves,
-- and opens the artist's account from /my-artists.
--
-- Who reads/writes: only our API (service role). RLS on, no client policies
-- (tasks/lessons.md, "A client write policy on a server-only table is pure
-- attack surface"). A row here is as powerful as the artist's password, so
-- nothing in the browser may ever create one.

create table if not exists public.managed_accounts (
  member_id uuid primary key references public.profiles(id) on delete cascade,
  manager_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (member_id <> manager_id)
);

create index if not exists managed_accounts_manager_idx
  on public.managed_accounts (manager_id);

alter table public.managed_accounts enable row level security;
revoke all on public.managed_accounts from anon, authenticated;

-- Karl's five existing artist accounts. Jade has none yet; he adds her from
-- the page.
insert into public.managed_accounts (member_id, manager_id)
select a.id, k.id
from public.profiles a
join public.profiles k on k.username = 'karlray' and k.role = 'admin'
where a.username in ('gloriajoyrivers', 'kaiel1music', 'shadai', 'rah', 'bino')
on conflict (member_id) do nothing;
