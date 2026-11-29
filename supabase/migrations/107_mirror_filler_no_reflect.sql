-- 107_mirror_filler_no_reflect
--
-- Karl, 28 Nov 2026: "too many" Without The Blacks / REFLECT episodes on Melori
-- Mirror. The hourly autoseed (seed_mirror_feed, cron mirror-feed-autoseed)
-- reserved at least one REFLECT episode per run. It now leaves the REFLECT
-- series out of the filler pool entirely; music previews and the other videos
-- still top the feed up. REFLECT stays on the Videos page; only Mirror filler
-- changes. Pinned posts (migration 106) are unaffected: they are not filler.

create or replace function public.seed_mirror_feed(target_count integer default 12)
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  live_count int;
  need int;
  inserted int := 0;
  -- Owner for platform videos with no artist attached (karlray, admin).
  fallback_owner uuid := 'ad930dea-5192-48ed-b4ae-cfeefd43e01f';
begin
  select count(*) into live_count
    from public.social_videos
   where expires_at > now()
     and is_filler;

  need := target_count - live_count;
  if need <= 0 then return 0; end if;

  with pool as (
    -- A. Music: track previews, credited to the artist who owns them.
    select a.profile_id                                            as user_id,
           t.title                                                 as title,
           case when a.name is not null then 'by ' || a.name end    as descr,
           coalesce(nullif(t.preview_url, ''), t.audio_url)         as media_url,
           r.cover_art_url                                         as thumb,
           'audio'::text                                           as media_type,
           'upload'::text                                          as src,
           null::text                                              as yt_id,
           null::boolean                                           as is_vert
      from public.tracks t
      join public.releases r on r.id = t.release_id
      join public.artists  a on a.id = r.artist_id
     where t.is_published
       and a.profile_id is not null
       and coalesce(nullif(t.preview_url, ''), t.audio_url) is not null

    union all

    -- B. YouTube: the permanent Videos page, minus the REFLECT series.
    select coalesce(a.profile_id, fallback_owner)                  as user_id,
           v.title,
           v.description                                           as descr,
           'https://www.youtube.com/watch?v=' || v.youtube_id       as media_url,
           coalesce(v.thumbnail_url,
                    'https://i.ytimg.com/vi/' || v.youtube_id || '/hqdefault.jpg') as thumb,
           'video'::text                                           as media_type,
           'youtube'::text                                         as src,
           v.youtube_id                                            as yt_id,
           v.is_vertical                                           as is_vert
      from public.videos v
      left join public.artists a on a.id = v.artist_id
     where v.is_active
       and v.youtube_id ~ '^[A-Za-z0-9_-]{11}$'
       and coalesce(v.series, '') <> 'REFLECT'
  ),
  avail as (
    select * from pool p
     where not exists (
       select 1
         from public.social_videos sv
        where sv.expires_at > now()
          and ( sv.video_url = p.media_url
                or (p.yt_id is not null and sv.youtube_id = p.yt_id) )
     )
  ),
  -- Balanced audio/video interleave.
  picked as (
    select user_id, title, descr, media_url, thumb, media_type, src, yt_id, is_vert,
           row_number() over (partition by media_type order by random()) as rn_in_type
      from avail
  ),
  fresh as (
    select * from picked order by rn_in_type, random() limit need
  ),
  ins as (
    insert into public.social_videos
      (user_id, title, description, video_url, thumbnail_url, media_type,
       source, youtube_id, youtube_url, is_vertical, expires_at, is_filler)
    select user_id,
           title,
           descr,
           media_url,
           thumb,
           media_type,
           src,
           yt_id,
           case when src = 'youtube' then media_url end,
           is_vert,
           -- Staggered 18-30h life so the feed turns over continuously.
           now() + interval '18 hours' + (random() * interval '12 hours'),
           true
      from fresh
    returning 1
  )
  select count(*) into inserted from ins;

  return inserted;
end;
$function$;
