-- 108_mirror_pinned_delete_guard
--
-- Pinned Mirror posts are locked in (Karl, 28 Nov 2026). The rotation sweep
-- already skips them (expires_at = 'infinity'); this also refuses a DELETE of a
-- pinned row, so neither an accidental tap on Delete nor a script can remove
-- one. To take a pinned post down: Unpin it on /admin/mirror, then delete.

create or replace function public.guard_pinned_social_video_delete()
returns trigger language plpgsql set search_path to '' as $$
begin
  if old.pinned_at is not null then
    raise exception 'This Mirror post is pinned. Unpin it before deleting it.' using errcode = 'P0001';
  end if;
  return old;
end;
$$;

drop trigger if exists trg_guard_pinned_social_video_delete on public.social_videos;
create trigger trg_guard_pinned_social_video_delete
  before delete on public.social_videos
  for each row execute function public.guard_pinned_social_video_delete();
