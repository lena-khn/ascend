-- Every account has exactly one username, and no two accounts share one.
--
-- Before: `profiles.username` was unique but optional, so most accounts had none and appeared only by
-- display name, which anyone can repeat ("Sam", "Sam", "Sam"). Now:
--   * a username is created automatically for every new account (from the display name, made unique
--     with a number when needed) and for every existing account that has none,
--   * it can be changed (Profile & privacy) but never removed, and never set to a reserved name,
--   * uniqueness stays case-insensitive: the existing check only allows lowercase [a-z0-9_]{3,20}, and
--     the app lower-cases before saving,
--   * username_available() lets the app say "taken" while typing, before saving.

create or replace function public.username_reserved(u text) returns boolean language sql immutable as $$
  -- Names that could pass for the app or its staff. Only checked when a username is set or changed.
  select lower(coalesce(u, '')) in ('admin', 'administrator', 'ascend', 'ascendapp', 'ascend_app', 'moderator', 'moderators', 'support',
    'staff', 'system', 'official', 'root', 'null', 'undefined', 'everyone', 'deleted', 'anonymous')
$$;

-- A free username based on `base` (usually the display name).
create or replace function public.make_username(base text) returns text language plpgsql volatile security definer set search_path = public as $$
declare
  stem text := left(regexp_replace(lower(coalesce(base, '')), '[^a-z0-9_]', '', 'g'), 15);
  candidate text;
  i int := 0;
begin
  if length(stem) < 3 or public.username_reserved(stem) then stem := left('player' || stem, 15); end if;
  candidate := stem;
  while public.username_reserved(candidate) or exists (select 1 from profiles where username = candidate) loop
    i := i + 1;
    candidate := stem || (floor(random() * 9000) + 1000)::int::text;
    if i > 50 then candidate := left(stem, 10) || substr(md5(random()::text), 1, 8); end if;
  end loop;
  return candidate;
end $$;
revoke all on function public.make_username(text) from public, anon, authenticated;

-- New rows always get one; changes are normalised and checked.
create or replace function public.trg_username() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.username is null or new.username = '' then new.username := make_username(new.name); return new; end if;
  elsif new.username is not distinct from old.username then
    return new;
  end if;
  if new.username is null or new.username = '' then raise exception 'username required' using errcode = '23502'; end if;
  new.username := lower(trim(new.username));
  if username_reserved(new.username) then raise exception 'username reserved' using errcode = '23514'; end if;
  return new;
end $$;
drop trigger if exists profiles_username on public.profiles;
create trigger profiles_username before insert or update of username on public.profiles for each row execute function public.trg_username();

-- Backfill, one row at a time so each new username sees the ones made before it.
do $$
declare r record;
begin
  for r in select id, name from public.profiles where username is null order by created_at loop
    update public.profiles set username = public.make_username(r.name) where id = r.id;
  end loop;
end $$;

alter table public.profiles alter column username set not null;

-- "Is this username free?" for the app, while typing. Answers for any account, including private ones
-- (otherwise a private account's name would look free and the save would fail later).
create or replace function public.username_available(u text) returns text language plpgsql stable security definer set search_path = public as $$
declare v text := lower(trim(coalesce(u, '')));
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if v !~ '^[a-z0-9_]{3,20}$' then return 'invalid'; end if;
  if exists (select 1 from profiles where username = v and id = auth.uid()) then return 'yours'; end if;
  if username_reserved(v) then return 'reserved'; end if;
  if exists (select 1 from profiles where username = v) then return 'taken'; end if;
  return 'available';
end $$;
revoke all on function public.username_available(text) from public, anon;
grant execute on function public.username_available(text) to authenticated;
