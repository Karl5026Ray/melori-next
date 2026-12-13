-- 117_drop_humanizer.sql
-- =============================================================================
-- Retire the Melori Humanizer (replaced in Artist Studio by Sonicclean, which
-- runs entirely in the browser and stores nothing).
--
-- Karl, 2026-12-12: "Delete all of it" — the old jobs, access grants and the
-- 5-minute stuck-job sweep. Counts at the time: humanize_jobs 6 rows,
-- humanizer_access 1 row.
--
-- The private `humanizer-stems` storage bucket is NOT removed here: Supabase
-- blocks deleting storage objects with SQL (that would orphan the files), so
-- the bucket is emptied and deleted through the Storage API / dashboard.
--
-- Applied to production (ouvovhwizsuhjxxmccex) on 2026-12-12 as
-- 117_drop_humanizer. Idempotent: safe to re-run.
-- =============================================================================

do $$
begin
  perform cron.unschedule('humanize-job-timeout')
  where exists (select 1 from cron.job where jobname = 'humanize-job-timeout');
end $$;

drop function if exists public.fail_stuck_humanize_jobs(int);

do $$
begin
  if exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'humanize_jobs'
  ) then
    alter publication supabase_realtime drop table public.humanize_jobs;
  end if;
end $$;

drop table if exists public.humanize_jobs;
drop function if exists public.humanize_jobs_set_updated_at();
drop table if exists public.humanizer_access;
