-- Streaks in Community, and creating community groups (servers) unlocked by streaks.
--
--   * streak_days(uid): the server's own count of days in a row with at least one completed habit,
--     from server-checked XP (habit, daily bonus, streak bonus, routine, comeback). It ends today or
--     yesterday (UTC), so a day that isn't over yet never breaks it. It can't be edited by a client.
--   * The streak shown on your public card (profiles.crest.streak) is always this verified number:
--     whatever the app sends is replaced on the way in, so nobody can show a streak they didn't earn.
--   * Creating a community group (server) needs a verified streak:
--       30+ days → you may own 1 group, 60+ → 3, 90+ → 5 (the existing maximum).
--     Joining groups stays open to everyone. Groups you already own are never removed. Official
--     servers (no owner) and ASCEND moderators are exempt. Group chats and guilds are not affected.
--     Enforced on the servers table itself, so no function or client can skip it.

create or replace function public.streak_days(uid uuid) returns int language sql stable security definer set search_path = public as $$
  with days as (
    select distinct day from xp_events
    where user_id = uid and source in ('habit', 'habit-day', 'streak', 'routine', 'comeback') and day >= utc_today() - 3650
  ),
  anchor as (select case when exists (select 1 from days where day = utc_today()) then utc_today() else utc_today() - 1 end as a),
  ranked as (
    select (select a from anchor) - day as off, (row_number() over (order by day desc) - 1)::int as rn
    from days where day <= (select a from anchor)
  )
  -- The unbroken run from the anchor backwards: offsets match row numbers until the first gap.
  select count(*)::int from ranked where off = rn
$$;
revoke all on function public.streak_days(uuid) from public, anon, authenticated;

create or replace function public.server_create_limit(streak int) returns int language sql immutable as $$
  select case when streak >= 90 then 5 when streak >= 60 then 3 when streak >= 30 then 1 else 0 end
$$;

-- What the app shows on "Create a group": your verified streak, how many you own, how many you may own.
create or replace function public.server_create_status()
returns table (streak int, owned int, allowed int, can_create boolean, next_at int, next_allowed int, exempt boolean)
language plpgsql stable security definer set search_path = public as $$
declare s int; o int; a int; m boolean;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  s := streak_days(auth.uid());
  o := (select count(*) from servers where owner = auth.uid())::int;
  m := is_mod(auth.uid());
  a := case when m then 5 else server_create_limit(s) end;
  return query select s, o, a, o < a,
    case when s < 30 then 30 when s < 60 then 60 when s < 90 then 90 else null end,
    case when s < 30 then 1 when s < 60 then 3 when s < 90 then 5 else null end,
    m;
end $$;
revoke all on function public.server_create_status() from public, anon;
grant execute on function public.server_create_status() to authenticated;

create or replace function public.trg_server_streak_gate() returns trigger language plpgsql security definer set search_path = public as $$
declare s int; lim int; have int;
begin
  if new.owner is null or is_mod(new.owner) then return new; end if;
  s := streak_days(new.owner);
  lim := server_create_limit(s);
  have := (select count(*) from servers where owner = new.owner);
  if have >= lim then
    if lim = 0 then
      raise exception 'Creating a community group unlocks at a 30-day streak. Your verified streak is % day%. You can join any group meanwhile.', s, case when s = 1 then '' else 's' end;
    end if;
    raise exception 'Your % -day streak lets you own % group%. Reach % days to create more.', s, lim, case when lim = 1 then '' else 's' end, case when s < 60 then 60 else 90 end;
  end if;
  return new;
end $$;
drop trigger if exists server_streak_gate on public.servers;
create trigger server_streak_gate before insert on public.servers for each row execute function public.trg_server_streak_gate();

-- The public card always carries the verified streak, never a number the app made up.
create or replace function public.trg_crest_streak() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.crest is not null and jsonb_typeof(new.crest) = 'object' then
    new.crest := new.crest || jsonb_build_object('streak', streak_days(new.id));
  end if;
  return new;
end $$;
drop trigger if exists profiles_crest_streak on public.profiles;
create trigger profiles_crest_streak before insert or update of crest on public.profiles for each row execute function public.trg_crest_streak();
