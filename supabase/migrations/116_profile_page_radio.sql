-- 116: Radio on a member's page.
--
-- Karl, 10 Dec 2026: a switch on each profile. When it is on, a visitor to that
-- page hears the member's own songs as a station, starting on the visitor's
-- first tap (browsers allow no sound before one). Members with no published
-- songs get Melori Radio instead. Off by default: nobody's page starts making
-- sound until its owner chooses that.
--
-- Plain additive column: older code that never selects it keeps working.

alter table public.profiles
  add column if not exists page_radio boolean not null default false;
