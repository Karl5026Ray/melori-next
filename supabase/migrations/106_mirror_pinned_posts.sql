-- 106_mirror_pinned_posts
--
-- Pinned Mirror posts (Karl, 28 Nov 2026): an admin can lock a post at the top
-- of Melori Mirror so it never rotates out.
--
--   pinned_at  set when pinned; pinned posts are listed first (newest pin first)
--              and are left out of the normal created_at-ordered pages.
--   expires_at a pinned post's expiry is set to 'infinity' by the pin route, so
--              the existing `expires_at > now()` feed filter keeps showing it
--              and rotate_expired_social_videos() (expires_at <= now()) never
--              archives it. Unpinning restores a normal 21-day expiry.

alter table public.social_videos
  add column if not exists pinned_at timestamptz;

create index if not exists social_videos_pinned_at_idx
  on public.social_videos (pinned_at desc)
  where pinned_at is not null;
