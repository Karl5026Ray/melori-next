-- 115: Per-gallery watermark switch; the public portfolio goes clean.
--
-- Karl, 9 Dec 2026: take the watermark off every image on the PUBLIC
-- photography page (melorimusic.org/photography -> the Karl Ray Photography
-- portfolio gallery). Clients judge the work through the stamp.
--
-- Private client galleries keep watermarked previews: the default stays true
-- and only the portfolio row is switched off. Existing previews are rebuilt
-- from the clean originals by POST /api/studio/gallery/<id>/rebuild-previews,
-- which refuses any gallery whose watermark_previews is still true.
alter table public.photo_galleries
  add column if not exists watermark_previews boolean not null default true;

update public.photo_galleries
   set watermark_previews = false
 where slug = 'karl-ray-photography-477a15ee';
