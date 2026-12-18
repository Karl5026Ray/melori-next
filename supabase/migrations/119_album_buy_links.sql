-- 119: a store link on albums, so a listener can buy the music (Karl, 18 Dec 2026).
--
-- Melori takes no money (087_drop_payments). The link points at the store that
-- sells the album (Amazon now, Apple once listed) and the album page shows it as
-- "Get the album": the same rule as /books, words but no store branding.
-- Both album systems get it: legacy `releases` and artist-uploaded `studio_albums`.

alter table public.releases
  add column if not exists buy_url text
  constraint releases_buy_url_https check (buy_url is null or buy_url ~ '^https://');

alter table public.studio_albums
  add column if not exists buy_url text
  constraint studio_albums_buy_url_https check (buy_url is null or buy_url ~ '^https://');

comment on column public.releases.buy_url is 'Outside store page that sells this release (https). Shown as "Get the album".';
comment on column public.studio_albums.buy_url is 'Outside store page that sells this album (https). Shown as "Get the album".';
