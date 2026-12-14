-- 118: Real handles for Apple / Google sign-ups (Karl, 13 Dec 2026)
--
-- Sign in with Apple (and Google) never sends a username, so handle_new_user()
-- fell back to 'user_' || first 8 of the id. 82 members carried a handle like
-- @user_c100fab9 on their page (Ricardo Rivers was the one Karl noticed).
--
-- 1. suggest_username(name, id): the member's name, lower-case, accents
--    folded, letters and digits only, max 20 chars; a number is added when
--    taken (ricardorivers, ricardorivers2 ...). Too short, generic or a
--    Melori brand name -> the old user_xxxxxxxx placeholder.
-- 2. handle_new_user() uses it when sign-up sent no username. A clash on the
--    unique index can never fail a sign-up again: it falls back to the
--    placeholder (the email form's own username clash included).
-- 3. Backfill: every live account still on a placeholder gets a real handle.
--    Old /social/profile/user_xxxxxxxx links keep working: the profile API
--    resolves that shape by the id prefix it was built from.

create extension if not exists unaccent with schema extensions;

create or replace function public.suggest_username(p_name text, p_id uuid)
returns text
language plpgsql
stable
set search_path = pg_catalog, public, extensions
as $$
declare
  placeholder text := 'user_' || substr(p_id::text, 1, 8);
  base text;
  candidate text;
  n int := 1;
begin
  base := left(
    regexp_replace(lower(extensions.unaccent(coalesce(p_name, ''))), '[^a-z0-9]', '', 'g'),
    20
  );
  if length(base) < 3
     or base in ('newuser', 'user', 'admin', 'support', 'root', 'help')
     or base like 'melori%' then
    return placeholder;
  end if;
  candidate := base;
  while exists (
    select 1 from public.profiles
    where lower(username) = candidate and id <> p_id
  ) loop
    n := n + 1;
    candidate := left(base, 18) || n::text;
  end loop;
  return candidate;
end;
$$;

revoke all on function public.suggest_username(text, uuid) from public, anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $function$
declare
  v_meta jsonb := coalesce(NEW.raw_user_meta_data, '{}'::jsonb);
  v_name text := coalesce(v_meta->>'display_name', v_meta->>'full_name', v_meta->>'name');
  v_username text := nullif(trim(v_meta->>'username'), '');
begin
  if v_username is null then
    v_username := public.suggest_username(v_name, NEW.id);
  end if;

  begin
    insert into public.profiles (id, username, full_name, display_name, role, avatar_url)
    values (
      NEW.id,
      v_username,
      coalesce(v_name, 'New User'),
      coalesce(v_name, 'New User'),
      coalesce(v_meta->>'role', 'free'),
      v_meta->>'avatar_url'
    )
    on conflict (id) do nothing;
  exception when unique_violation then
    -- Another sign-up took the handle a moment ago: never fail the sign-up.
    insert into public.profiles (id, username, full_name, display_name, role, avatar_url)
    values (
      NEW.id,
      'user_' || substr(NEW.id::text, 1, 8),
      coalesce(v_name, 'New User'),
      coalesce(v_name, 'New User'),
      coalesce(v_meta->>'role', 'free'),
      v_meta->>'avatar_url'
    )
    on conflict (id) do nothing;
  end;
  return NEW;
end;
$function$;

-- Backfill, oldest account first so the earlier member keeps the plain handle.
do $$
declare
  r record;
  v text;
begin
  for r in
    select id, username, display_name
    from public.profiles
    where username ~ '^user_[0-9a-f]{8}$' and deleted_at is null
    order by created_at
  loop
    v := public.suggest_username(r.display_name, r.id);
    if v <> r.username then
      update public.profiles set username = v, updated_at = now() where id = r.id;
    end if;
  end loop;
end $$;
