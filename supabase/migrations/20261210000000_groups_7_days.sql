-- Creating a community group now unlocks sooner, while the community is small:
--   7-day verified streak → you may own 1 group, 60 days → 3, 90 days → 5 (was 30 / 60 / 90).
-- Everything else from 20261208000000_streak_groups.sql is unchanged: the streak is server-verified,
-- groups you already own are kept, moderators/admins and official groups are exempt.

create or replace function public.server_create_limit(streak int) returns int language sql immutable as $$
  select case when streak >= 90 then 5 when streak >= 60 then 3 when streak >= 7 then 1 else 0 end
$$;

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
    case when s < 7 then 7 when s < 60 then 60 when s < 90 then 90 else null end,
    case when s < 7 then 1 when s < 60 then 3 when s < 90 then 5 else null end,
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
      raise exception 'Creating a community group unlocks at a 7-day streak. Your verified streak is % day%. You can join any group meanwhile.', s, case when s = 1 then '' else 's' end;
    end if;
    raise exception 'Your %-day streak lets you own % group%. Reach % days to create more.', s, lim, case when lim = 1 then '' else 's' end, case when s < 60 then 60 else 90 end;
  end if;
  return new;
end $$;
