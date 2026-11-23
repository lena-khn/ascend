-- Creating a community challenge unlocks at 2,500 XP (server-checked XP from real missions).
-- Joining challenges stays free for everyone. Official challenges (no creator) and moderators are
-- exempt. Enforced on the table itself, so no client or function can skip it.

create or replace function public.challenge_create_min_xp() returns int language sql immutable as $$ select 2500 $$;

-- What the app shows on the "New challenge" screen.
create or replace function public.challenge_create_status() returns table (xp int, needed int, allowed boolean)
language sql stable security definer set search_path = public as $$
  select lifetime_xp(auth.uid()), challenge_create_min_xp(),
    lifetime_xp(auth.uid()) >= challenge_create_min_xp() or is_mod(auth.uid())
$$;
revoke all on function public.challenge_create_status() from public, anon;
grant execute on function public.challenge_create_status() to authenticated;

create or replace function public.trg_challenge_xp_gate() returns trigger language plpgsql security definer set search_path = public as $$
declare have int;
begin
  if new.created_by is null or is_mod(new.created_by) then return new; end if;
  have := lifetime_xp(new.created_by);
  if have < challenge_create_min_xp() then
    raise exception 'Creating a challenge unlocks at % XP. You have % — keep completing missions, and join any challenge meanwhile.',
      to_char(challenge_create_min_xp(), 'FM9,999'), to_char(have, 'FM999,999');
  end if;
  return new;
end $$;
drop trigger if exists challenge_xp_gate on public.events;
create trigger challenge_xp_gate before insert on public.events for each row execute function public.trg_challenge_xp_gate();
