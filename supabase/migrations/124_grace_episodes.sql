-- 124_grace_episodes
--
-- Karl, 1 Jan 2027: a page for Grace (Taste & Grace) on Melori at /grace, with
-- one episode added per day, plus one episode a week on Melori Mirror.
--
-- An episode shows on /grace once goes_live_at has passed. New episodes are
-- found on the YouTube channel and queued by /api/cron/grace-episodes.

create table if not exists public.grace_episodes (
  dish int primary key check (dish > 0),
  youtube_id text not null unique check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  price int not null default 0 check (price >= 0),
  title text not null,
  goes_live_at timestamptz not null,
  mirror_posted_at timestamptz
);
-- Server-side only: no policies, so the public API cannot read ahead or write.
alter table public.grace_episodes enable row level security;

-- Dish #1 is up at launch; then one a day at 6 AM Chicago, the channel's hour.
insert into public.grace_episodes (dish, youtube_id, price, title, goes_live_at)
select v.dish, v.youtube_id, v.price, v.title,
       case when v.dish = 1 then now()
            else (date_trunc('day', now() at time zone 'America/Chicago')
                  + make_interval(days => v.dish - 1, hours => 6)) at time zone 'America/Chicago'
       end
from (values
  (1, 'dFBpM9bO4U4', 18, 'Truffle Pasta'),
  (2, 'UoeyqblFEfo', 14, 'Jollof Rice & Fried Plantain'),
  (3, '9LhBn0qPCzM', 19, 'Shrimp & Grits'),
  (4, 'GlFwYpeR3DM', 13, 'Mango Habanero Wings'),
  (5, 'jXaAtnBvZBY', 17, 'Rainbow Poke Bowl'),
  (6, '1XRVoR528m4', 9, 'Peach Cobbler'),
  (7, 'TYkDyGnaCgo', 16, 'Jerk Chicken, Rice & Peas'),
  (8, 'Xw3oVPv5skE', 12, 'Lemon Ricotta Pancakes'),
  (9, '8y2P8sAdCSM', 15, 'Birria Tacos'),
  (10, 'J1ZK6bDQqYs', 22, 'Blackened Salmon & Mango Salsa'),
  (11, 'w7wm-HSJgtA', 14, 'Suya Beef Skewers'),
  (12, 'lvlxcQPDtro', 11, 'Beet & Citrus Salad'),
  (13, 'L1zvlDvXrO0', 26, 'Lobster Mac & Cheese'),
  (14, 'tIuAa9O314U', 24, 'Oxtail Stew'),
  (15, '7ygibXqGUQI', 17, 'Hot-Honey Chicken & Red Velvet Waffles'),
  (16, 'auupwlOW9FQ', 15, 'Thai Green Curry'),
  (17, 'sF2e6nBSZTA', 16, 'Egusi Soup & Pounded Yam'),
  (18, 'XorSd_ZzkUk', 8, 'Strawberry Shortcake Parfait'),
  (19, 'L474--r7tp4', 28, 'Cajun Seafood Boil'),
  (20, 'AJGLX1OLDgo', 12, 'Shakshuka'),
  (21, 'aFDgJjMEim8', 18, 'Smoked Brisket Sliders'),
  (22, 'MZ3H-PXxUyU', 10, 'Dragon Fruit Smoothie Bowl'),
  (23, 'bOtupi1zi_0', 7, 'Puff-Puff & Berry Dip'),
  (24, 'maVE84EN4hw', 16, 'Chicken Tikka Masala'),
  (25, 'pAL7LTSLT-Q', 27, 'Lamb Chops & Mint Chimichurri'),
  (26, '5_n6omVwI4U', 13, 'Rainbow Buddha Bowl'),
  (27, '2ACZBHTiv1o', 21, 'Crab Cakes & Remoulade'),
  (28, 'rYoBcBp0hr4', 9, 'Sweet Potato Pie'),
  (29, 'iKC8EEJ9lIc', 24, 'Seafood Paella'),
  (30, 'T2tg7Vv3MLQ', 30, 'Seared Scallops & Pea Purée'),
  (31, 'u_gyvHSkai8', 16, 'Peri-Peri Chicken & Charred Corn'),
  (32, 'Cabfpm956f0', 9, 'Mango Sticky Rice'),
  (33, 'El3I9LdVAfk', 8, 'Kelewele, Spiced Plantain')
) as v(dish, youtube_id, price, title)
on conflict (dish) do nothing;

-- Weekly reshare on Melori Mirror: the oldest dish not yet reshared that is
-- already on Grace's page. Stays up 7 days. Starts over when all have run.
create or replace function public.post_weekly_taste_and_grace()
 returns integer
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  ep public.grace_episodes;
begin
  -- A second run in the same week posts nothing.
  if exists (select 1 from public.grace_episodes
              where mirror_posted_at > now() - interval '6 days') then
    return 0;
  end if;

  select * into ep from public.grace_episodes
   where goes_live_at <= now()
   order by mirror_posted_at nulls first, dish
   limit 1 for update skip locked;
  if not found then return 0; end if;

  insert into public.social_videos
    (user_id, title, description, video_url, thumbnail_url, media_type,
     source, youtube_id, youtube_url, is_vertical, is_filler, expires_at)
  values
    ('ad930dea-5192-48ed-b4ae-cfeefd43e01f', -- karlray
     'Taste & Grace, Dish #' || ep.dish || ': ' || ep.title,
     'Grace sells one dish a day to open her own restaurant. Free meal planner: melorimusic.org/grace. Join at melori.org',
     'https://www.youtube.com/watch?v=' || ep.youtube_id,
     'https://i.ytimg.com/vi/' || ep.youtube_id || '/hqdefault.jpg',
     'video', 'youtube', ep.youtube_id,
     'https://www.youtube.com/watch?v=' || ep.youtube_id,
     true, false, now() + interval '7 days');

  update public.grace_episodes set mirror_posted_at = now() where dish = ep.dish;
  return 1;
end;
$function$;

revoke all on function public.post_weekly_taste_and_grace() from public, anon, authenticated;

-- Sundays 16:00 UTC: 10 AM Chicago in winter, 11 AM in summer.
select cron.schedule('mirror-weekly-taste-and-grace', '0 16 * * 0',
  'select public.post_weekly_taste_and_grace();');
