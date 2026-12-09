-- 114: The Drop is written only through /api/social/talent/drops.
--
-- 113 let a badge holder INSERT into talent_drops straight from the browser
-- client, which would skip the API's text/image moderation and its flyer and
-- link checks (caught in review on PR #544). The API writes with the service
-- role, so no authenticated INSERT policy is needed: with RLS on and no policy,
-- direct client inserts are refused. Reads and deleting your own stay as they are.
drop policy if exists talent_drops_insert_badge_holder on public.talent_drops;
