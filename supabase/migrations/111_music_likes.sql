-- 111_music_likes
--
-- ♪ likes on albums and songs (Karl, 8 Dec 2026): "a space to show if you like
-- a song or album... a music symbol would be perfect, with a number next to
-- it for likes."
--
-- One row per (member, item). An item is a legacy release ('release', integer
-- id as text), a studio album ('studio_album', uuid) or a studio track
-- ('studio_track', uuid) — the same kinds as CatalogItem in src/lib/catalog.ts.
--
-- Who writes: only our API (/api/music/likes, service role), after it checks
-- the caller is signed in and the item is public. So the table has RLS on and
-- NO client policies: there is nothing for a browser to read or write directly
-- (tasks/lessons.md, "A client write policy on a server-only table is pure
-- attack surface"). Counts are served by the two functions below, which only
-- the service role may execute.

create table if not exists public.music_likes (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  item_kind text not null check (item_kind in ('release', 'studio_album', 'studio_track')),
  item_id text not null check (char_length(item_id) between 1 and 64),
  created_at timestamptz not null default now(),
  unique (profile_id, item_kind, item_id)
);

create index if not exists music_likes_item_idx on public.music_likes (item_kind, item_id);
create index if not exists music_likes_created_idx on public.music_likes (created_at desc);

alter table public.music_likes enable row level security;
revoke all on public.music_likes from anon, authenticated;

-- Like counts for a list of keys ('kind:id').
create or replace function public.music_like_counts(p_keys text[])
returns table (key text, likes bigint)
language sql
stable
security definer
set search_path = public
as $$
  select ml.item_kind || ':' || ml.item_id as key, count(*)::bigint as likes
    from public.music_likes ml
   where ml.item_kind || ':' || ml.item_id = any (p_keys)
   group by ml.item_kind, ml.item_id;
$$;

-- Most-liked items since a moment (the /music "Most liked this week" row).
create or replace function public.music_likes_top(p_since timestamptz, p_limit int default 12)
returns table (key text, likes bigint)
language sql
stable
security definer
set search_path = public
as $$
  select ml.item_kind || ':' || ml.item_id as key, count(*)::bigint as likes
    from public.music_likes ml
   where ml.created_at >= p_since
   group by ml.item_kind, ml.item_id
   order by count(*) desc, max(ml.created_at) desc
   limit greatest(1, least(coalesce(p_limit, 12), 100));
$$;

revoke all on function public.music_like_counts(text[]) from public, anon, authenticated;
revoke all on function public.music_likes_top(timestamptz, int) from public, anon, authenticated;
grant execute on function public.music_like_counts(text[]) to service_role;
grant execute on function public.music_likes_top(timestamptz, int) to service_role;
