-- One profile per account, for every sign-in method (email or Google).
--  * New accounts: the signup trigger takes the name from email sign-up metadata (`name`) or Google
--    (`full_name` / `name`), falling back to the part of the email before the @.
--  * Existing accounts without a profile row are repaired here and by ensure_profile() at sign-in.
--  * The primary key (= auth user id) makes duplicates impossible.

create or replace function public.display_name_for(u auth.users) returns text language sql stable as $$
  select left(coalesce(nullif(trim(u.raw_user_meta_data ->> 'name'), ''), nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(coalesce(u.email, ''), '@', 1), ''), 'Player'), 60)
$$;
revoke all on function public.display_name_for(auth.users) from public, anon, authenticated;

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public, auth as $$
begin
  insert into profiles (id, name) values (new.id, display_name_for(new)) on conflict (id) do nothing;
  return new;
end $$;

-- Repair: accounts that never got a profile row.
insert into public.profiles (id, name)
select u.id, public.display_name_for(u) from auth.users u where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;

-- Called by the app right after sign-in: guarantees the row exists and returns the person's own account details.
create or replace function public.ensure_profile() returns table (id uuid, name text, username text, email text, avatar_path text, role text, profile_complete boolean, created_at timestamptz)
language plpgsql security definer set search_path = public, auth as $$
#variable_conflict use_column
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into profiles (id, name) select u.id, display_name_for(u) from auth.users u where u.id = auth.uid() on conflict (id) do nothing;
  return query
    select p.id, p.name, p.username, (select u.email from auth.users u where u.id = p.id)::text, p.avatar_path, p.role,
      (coalesce(p.name, '') <> '' and p.username is not null), p.created_at
    from profiles p where p.id = auth.uid();
end $$;
revoke all on function public.ensure_profile() from public, anon;
grant execute on function public.ensure_profile() to authenticated;
