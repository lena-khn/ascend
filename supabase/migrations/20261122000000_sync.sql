-- Cloud backup of each user's progress, automatic profile rows, and XP sources for the
-- newer mission types. Backups are private to their owner (RLS).

create table public.user_snapshots (
  user_id uuid primary key references auth.users on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.user_snapshots enable row level security;
create policy "own snapshot" on public.user_snapshots for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- The server profile keeps only what others may see (name, privacy switch). Faith, goals and
-- schedule live only in the owner's private snapshot.
alter table public.profiles drop column faith, drop column areas, drop column paths, drop column minutes, drop column wake, drop column sleep, drop column premium_plan, drop column premium_renews;

-- Names readable by signed-in users (for leaderboards and chat), unless the profile is private.
create policy "read public profile names" on public.profiles for select to authenticated using (not private_profile or auth.uid() = id);

-- Create the profile row when someone signs up.
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, name) values (new.id, coalesce(new.raw_user_meta_data ->> 'name', '')) on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Same rules as before (300/day cap, one reward per ref), with the newer sources allowed.
create or replace function public.award_xp(p_amount int, p_label text, p_source text, p_ref text)
returns int language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'utc')::date;
  earned int;
  granted int;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_source not in ('habit','task','routine','milestone','goal','quest','weekly','checkin','reflection','comeback','workout','focus','reading','reset') then raise exception 'bad source'; end if;
  if exists (select 1 from xp_events where user_id = auth.uid() and ref = p_ref) then return 0; end if;
  select coalesce(sum(amount), 0) into earned from xp_events where user_id = auth.uid() and day = today and source not in ('milestone','goal');
  granted := case when p_source in ('milestone','goal') then least(p_amount, 150) else greatest(0, least(p_amount, 300 - earned)) end;
  if granted > 0 then
    insert into xp_events (user_id, amount, label, source, ref) values (auth.uid(), granted, p_label, p_source, p_ref);
  end if;
  return granted;
end $$;

-- Corrections remove XP the same way they do on the phone (owner only, same day only).
create or replace function public.revoke_xp(p_ref text) returns void language sql security definer set search_path = public as $$
  delete from xp_events where user_id = auth.uid() and ref = p_ref and day = (now() at time zone 'utc')::date
$$;

-- Leaderboard excludes private activity (reflections and resets) as well as private profiles.
create or replace view public.weekly_leaderboard with (security_invoker = false) as
  select p.id, p.name, sum(x.amount)::int as xp
  from xp_events x join profiles p on p.id = x.user_id
  where x.day >= (now() at time zone 'utc')::date - 6 and not p.private_profile and x.source not in ('reflection', 'reset')
  group by p.id, p.name;
revoke all on public.weekly_leaderboard from anon;
grant select on public.weekly_leaderboard to authenticated;

alter publication supabase_realtime add table public.community_messages;

-- Google Play requires in-app account deletion. Deleting the auth user cascades to every
-- table above (snapshots, XP, messages, check-ins, reflections, profile).
create or replace function public.delete_my_account() returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account() from public;
grant execute on function public.delete_my_account() to authenticated;
