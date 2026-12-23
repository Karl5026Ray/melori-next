-- 122: private school picture-day photos, opened with a family code.
--
-- Karl, 2026-12-23: "uploading to melori to individual folders and giving
-- access to kids or parents that want certain pictures ... mark which photos
-- become available and parents get a code to utilize to retrieve it."
--
-- These are photographs of children, so they do NOT reuse photo_galleries:
-- that feature keeps previews in a public bucket and lets the public read
-- active galleries. Here every file, previews included, sits in the private
-- gallery-originals bucket under school/, and only our API (service role) can
-- read or write a row. RLS on, no client policies (tasks/lessons.md).
--
-- `code` is stored as it is typed, not hashed: Karl has to be able to look it
-- up again when a parent loses the slip, and nothing but the service role can
-- read this table.

create table if not exists public.school_albums (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  school text not null check (length(school) between 1 and 120),
  folder text not null check (length(folder) between 1 and 300),
  student text not null check (length(student) between 1 and 160),
  grade text not null default '' check (length(grade) <= 60),
  teacher text not null default '' check (length(teacher) <= 120),
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{10}$'),
  is_active boolean not null default true,
  expires_at timestamptz not null,
  last_opened_at timestamptz,
  created_at timestamptz not null default now(),
  unique (owner_id, school, folder)
);

create table if not exists public.school_photos (
  id uuid primary key default gen_random_uuid(),
  album_id uuid not null references public.school_albums(id) on delete cascade,
  filename text not null check (length(filename) between 1 and 200),
  -- hidden: Karl only. proof: family sees a watermarked copy. download: family
  -- can save the full-size file.
  status text not null default 'hidden' check (status in ('hidden', 'proof', 'download')),
  is_ready boolean not null default false,
  download_count integer not null default 0,
  created_at timestamptz not null default now(),
  unique (album_id, filename)
);

alter table public.school_albums enable row level security;
alter table public.school_photos enable row level security;
revoke all on public.school_albums from anon, authenticated;
revoke all on public.school_photos from anon, authenticated;
