-- 123: only the server can make someone an admin.
--
-- Karl, 2026-12-29: "a person could also delete albums which should not be at
-- there disposal". The gallery routes do check owner-or-admin, but any member
-- could turn themselves into an admin, in two ways:
--
--   1. "Users can update own profile" lets a member update every column of
--      their own row, profiles.role included.
--   2. handle_new_user() copied `role` from the sign-up metadata, which the
--      person signing up controls.
--
-- The same guard covers the other fields only the server sets: verified badge,
-- account status, phone check, moderation result, payment ids.
-- Follower counts are left out on purpose: the on_follow_change trigger on
-- public.follows updates them as the caller.
--
-- Members keep editing the rest of their profile. The server (service_role)
-- and the SQL editor are not affected.

create or replace function public.protect_profile_privileges()
returns trigger
language plpgsql
set search_path to 'pg_catalog', 'public'
as $$
begin
  -- Not SECURITY DEFINER on purpose: current_user must be the caller's role.
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if new.role is distinct from old.role
     or new.verified is distinct from old.verified
     or new.status is distinct from old.status
     or new.is_internal_test is distinct from old.is_internal_test
     or new.phone is distinct from old.phone
     or new.phone_verified_at is distinct from old.phone_verified_at
     or new.deleted_at is distinct from old.deleted_at
     or new.deleted_reason is distinct from old.deleted_reason
     or new.suspended_reason is distinct from old.suspended_reason
     or new.bio_moderation_status is distinct from old.bio_moderation_status
     or new.bio_moderation_reason is distinct from old.bio_moderation_reason
     or new.stripe_customer_id is distinct from old.stripe_customer_id
     or new.stripe_subscription_id is distinct from old.stripe_subscription_id
     or new.apple_original_transaction_id is distinct from old.apple_original_transaction_id then
    raise exception 'This profile field can only be changed by Melori'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_privileges on public.profiles;
create trigger trg_protect_profile_privileges
  before update on public.profiles
  for each row execute function public.protect_profile_privileges();

-- Same function as 118, except that sign-up metadata can only choose an
-- ordinary role. Anything else, 'admin' included, becomes 'free'.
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
  v_role text := case when v_meta->>'role' in ('free', 'superfan', 'artist')
                      then v_meta->>'role' else 'free' end;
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
      v_role,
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
      v_role,
      v_meta->>'avatar_url'
    )
    on conflict (id) do nothing;
  end;
  return NEW;
end;
$function$;
