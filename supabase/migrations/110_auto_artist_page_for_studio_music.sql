-- 110_auto_artist_page_for_studio_music
--
-- Problem (Karl, 8 Dec 2026): a member uploads music, but the artist name on
-- the album/single cards is plain text, not a link. Catalog cards only link
-- to an artist page that will resolve (artists row with is_published = true,
-- see getArtistRefsByProfileId in src/lib/catalog.ts). Two members had
-- published music with no live page: one had an unpublished artists row,
-- one had no artists row at all.
--
-- Fix: the moment a studio track is published and clean, make sure its
-- uploader has a published artist page. Publishes an existing row, or creates
-- one from the member's display name. Backfills everyone already affected.

create or replace function public.ensure_artist_page_for_studio_track()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_avatar text;
  v_base text;
begin
  if new.profile_id is null
     or new.status is distinct from 'published'
     or new.moderation_status is distinct from 'clean' then
    return new;
  end if;

  update public.artists
     set is_published = true, updated_at = now()
   where profile_id = new.profile_id
     and is_published is distinct from true;

  if not exists (select 1 from public.artists where profile_id = new.profile_id) then
    select coalesce(nullif(trim(p.display_name), ''), nullif(trim(new.artist), ''), p.username, 'Melori Artist'),
           p.avatar_url
      into v_name, v_avatar
      from public.profiles p
     where p.id = new.profile_id;

    v_name := coalesce(v_name, nullif(trim(new.artist), ''), 'Melori Artist');
    v_base := trim(both '-' from regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g'));
    if v_base = '' then v_base := 'artist'; end if;

    insert into public.artists (name, slug, profile_id, avatar_url, is_published)
    values (v_name, left(v_base, 50) || '-' || left(new.profile_id::text, 8),
            new.profile_id, v_avatar, true)
    on conflict do nothing;
  end if;

  return new;
end;
$$;

revoke all on function public.ensure_artist_page_for_studio_track() from public, anon, authenticated;

drop trigger if exists trg_ensure_artist_page on public.studio_tracks;
create trigger trg_ensure_artist_page
after insert or update of status, moderation_status, profile_id on public.studio_tracks
for each row execute function public.ensure_artist_page_for_studio_track();

-- Backfill: publish existing rows for members with published, clean music.
update public.artists a
   set is_published = true, updated_at = now()
 where a.is_published is distinct from true
   and exists (
     select 1 from public.studio_tracks st
      where st.profile_id = a.profile_id
        and st.status = 'published' and st.moderation_status = 'clean');

-- Backfill: create pages for members with published music and no artists row.
insert into public.artists (name, slug, profile_id, avatar_url, is_published)
select coalesce(nullif(trim(p.display_name), ''), x.track_artist, p.username, 'Melori Artist'),
       left(coalesce(nullif(trim(both '-' from regexp_replace(lower(coalesce(nullif(trim(p.display_name), ''), x.track_artist, p.username, 'artist')), '[^a-z0-9]+', '-', 'g')), ''), 'artist'), 50)
         || '-' || left(p.id::text, 8),
       p.id, p.avatar_url, true
  from (
    select st.profile_id, max(nullif(trim(st.artist), '')) as track_artist
      from public.studio_tracks st
     where st.status = 'published' and st.moderation_status = 'clean' and st.profile_id is not null
     group by st.profile_id
  ) x
  join public.profiles p on p.id = x.profile_id
 where not exists (select 1 from public.artists a where a.profile_id = x.profile_id)
on conflict do nothing;
