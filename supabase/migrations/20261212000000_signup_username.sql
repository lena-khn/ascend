-- Choose your username when you create an account.
--
-- Usernames were already unique for everyone (unique index, lower-case only, reserved names refused),
-- but at sign-up one was made up from the display name ("sam4821"). Now the sign-up screen asks for a
-- username, checks it while you type (username_free, also for signed-out visitors), and sends it with
-- the sign-up. The new profile takes exactly that username when it's valid and still free; if someone
-- took it in the meantime, or none was given (Google), a unique one is generated as before, so a
-- sign-up never fails because of the username.

-- "Is this username free?" before an account exists. Says nothing about who has it.
create or replace function public.username_free(u text) returns text language plpgsql stable security definer set search_path = public as $$
declare v text := lower(trim(coalesce(u, '')));
begin
  if v !~ '^[a-z0-9_]{3,20}$' then return 'invalid'; end if;
  if username_reserved(v) then return 'reserved'; end if;
  if exists (select 1 from profiles where username = v) then return 'taken'; end if;
  return 'available';
end $$;
revoke all on function public.username_free(text) from public;
grant execute on function public.username_free(text) to anon, authenticated;

-- New profiles: the username requested at sign-up (auth metadata `username`) when it's usable,
-- otherwise a generated unique one. Changes later work exactly as before.
create or replace function public.trg_username() returns trigger language plpgsql security definer set search_path = public as $$
declare wanted text;
begin
  if tg_op = 'INSERT' then
    if new.username is null or new.username = '' then
      select lower(trim(raw_user_meta_data ->> 'username')) into wanted from auth.users where id = new.id;
      if wanted ~ '^[a-z0-9_]{3,20}$' and not username_reserved(wanted) and not exists (select 1 from profiles where username = wanted) then
        new.username := wanted;
      else
        new.username := make_username(coalesce(nullif(wanted, ''), new.name));
      end if;
      return new;
    end if;
  elsif new.username is not distinct from old.username then
    return new;
  end if;
  if new.username is null or new.username = '' then raise exception 'username required' using errcode = '23502'; end if;
  new.username := lower(trim(new.username));
  if username_reserved(new.username) then raise exception 'username reserved' using errcode = '23514'; end if;
  return new;
end $$;
