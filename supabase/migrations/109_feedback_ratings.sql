-- 109: Feedback, for real this time — plus star ratings (Karl, 2026-12-03:
-- "share the app and ask people to review it and leave comments on the app
-- itself").
--
-- WHY THIS EXISTS: 006_feedback.sql was never applied to production. On
-- 2026-12-03 public.feedback did not exist, so every "Help us improve"
-- submission from /karlray since it shipped returned a 500 and was lost.
-- This migration creates the table if missing (same shape as 006) and then
-- widens it for the in-app feedback page /feedback:
--   * name / email / comment become optional — a star rating alone is fine,
--     and Android beta testers are often not signed in on the web;
--   * rating 1-5, platform (web/android/ios), page, user_id, status.
--
-- Still service-role only: RLS on, NO client policies. Only POST
-- /api/feedback writes and only /api/admin/feedback reads.

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  name text,
  email text,
  comment text,
  source text,
  user_agent text,
  created_at timestamptz not null default now()
);

alter table public.feedback alter column name drop not null;
alter table public.feedback alter column email drop not null;
alter table public.feedback alter column comment drop not null;

alter table public.feedback add column if not exists rating smallint;
alter table public.feedback add column if not exists platform text not null default 'web';
alter table public.feedback add column if not exists page text;
alter table public.feedback add column if not exists user_id uuid references auth.users(id) on delete set null;
alter table public.feedback add column if not exists status text not null default 'new';

do $$ begin
  alter table public.feedback add constraint feedback_rating_range check (rating is null or rating between 1 and 5);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.feedback add constraint feedback_platform_check check (platform in ('web', 'android', 'ios'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.feedback add constraint feedback_status_check check (status in ('new', 'read', 'archived'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.feedback add constraint feedback_has_content
    check (rating is not null or (comment is not null and char_length(comment) > 0));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.feedback add constraint feedback_lengths check (
    (name is null or char_length(name) <= 100)
    and (email is null or char_length(email) <= 254)
    and (comment is null or char_length(comment) <= 2000)
    and (page is null or char_length(page) <= 200)
  );
exception when duplicate_object then null; end $$;

create index if not exists feedback_created_at_idx on public.feedback (created_at desc);

alter table public.feedback enable row level security;
