-- XP sources the app awards but the server used to refuse ("bad source"), which made them retry on
-- every sync and could hold newer XP back from rankings.
--
--   * 'habit-day' (every scheduled habit done today, 25 XP): normal daily XP, inside the 300/day cap.
--   * 'streak'    (per-habit streak milestone bonus, 10–365 XP): a one-off bonus like 'milestone',
--                 outside the daily cap, at most 300 per award (the xp_events limit).
--
-- Deliberately NOT accepted: 'self-control' and 'urge' (Break Bad Habits / Quit Counter recovery).
-- That XP stays personal: the app never sends it (src/lib/sync.ts PRIVATE_XP_SOURCES), and the server
-- rejects it here too, so recovery work can never show up in rankings, leagues, guilds or challenges.
-- Everything else is unchanged from 20261204000000_quit_counter.sql.

create or replace function public.award_xp(p_amount int, p_label text, p_source text, p_ref text)
returns int language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'utc')::date;
  earned int;
  granted int;
  n int;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_source = 'quit' then
    -- Rare by design (fixed milestones, once per ref), so no daily cap, but each award is bounded.
    if p_ref is null or p_ref !~ '^quit:[a-z0-9]{1,12}:[0-9]{1,6}$' then raise exception 'bad ref'; end if;
    granted := least(greatest(coalesce(p_amount, 0), 0), 150);
    if granted = 0 then return 0; end if;
    insert into private_xp_events (user_id, amount, label, source, ref) values (auth.uid(), granted, left(p_label, 120), 'quit', p_ref)
      on conflict (user_id, ref) do nothing;
    get diagnostics n = row_count;
    return case when n > 0 then granted else 0 end;
  end if;
  if p_source not in ('habit','habit-day','streak','task','routine','milestone','goal','quest','weekly','checkin','reflection','comeback','workout','focus','reading','reset','boss') then raise exception 'bad source'; end if;
  if p_source = 'streak' and (p_ref is null or p_ref !~ '^streak:') then raise exception 'bad ref'; end if;
  if exists (select 1 from xp_events where user_id = auth.uid() and ref = p_ref) then return 0; end if;
  select coalesce(sum(amount), 0) into earned from xp_events where user_id = auth.uid() and day = today and source not in ('milestone','goal','boss','streak');
  granted := case
    when p_source in ('milestone','goal') then least(p_amount, 150)
    when p_source in ('boss','streak') then least(p_amount, 300)
    else greatest(0, least(p_amount, 300 - earned)) end;
  if granted > 0 then
    insert into xp_events (user_id, amount, label, source, ref) values (auth.uid(), granted, left(p_label, 120), p_source, p_ref);
  end if;
  return granted;
end $$;
revoke all on function public.award_xp(int, text, text, text) from public, anon;
grant execute on function public.award_xp(int, text, text, text) to authenticated;
