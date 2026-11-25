-- =================================================================================================
-- Rankings: a 'today' period (current UTC day) alongside week / season(month) / all, and a stable,
-- fair order for ties.
--
-- Rules are unchanged and apply to everyone the same way:
--   * Only server-written xp_events count (award_xp: 300/day cap, one reward per ref).
--   * Reflections and resets are never ranked.
--   * Each period is a separate window over the same events, so lifetime XP never leaks into a
--     period board: a player with no XP in the window simply isn't on that board.
--   * Equal XP shares the same place (rank()). Display order among ties: whoever reached that total
--     first, then id — so the list never reshuffles between refreshes.
-- =================================================================================================
create or replace function public.leaderboard(p_scope text default 'global', p_period text default 'week', p_limit int default 100)
returns table (user_id uuid, name text, username text, country text, crest jsonb, league text, xp int, place int)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  today date := (now() at time zone 'utc')::date;
  since date := case p_period
    when 'today' then (now() at time zone 'utc')::date
    when 'week' then (now() at time zone 'utc')::date - 6
    when 'season' then season_start()
    when 'month' then season_start()
    else '2000-01-01'::date end;
  my_country text; my_league text; my_guild uuid;
begin
  if me is null then raise exception 'not signed in'; end if;
  select p.country into my_country from profiles p where p.id = me;
  my_league := league_of(me);
  select gm.guild_id into my_guild from guild_members gm where gm.user_id = me;
  return query
    with board as (
      select p.id, p.name, p.username, p.country, case when p.share_stats or p.id = me then p.crest else '{}'::jsonb end as crest,
        coalesce((select sl.league from season_leagues sl where sl.user_id = p.id and sl.season = season_start()), league_for_xp(lifetime_xp(p.id))) as league,
        coalesce(sum(x.amount), 0)::int as xp,
        max(x.created_at) as reached
      from profiles p
      join xp_events x on x.user_id = p.id and x.day >= since and x.day <= today and x.source not in ('reflection', 'reset')
      where (not p.private_profile or p.id = me) and not is_blocked(me, p.id)
        and case p_scope
          when 'country' then p.country is not null and p.country = my_country
          when 'friends' then p.id = me or is_friend(me, p.id)
          when 'league' then coalesce((select sl.league from season_leagues sl where sl.user_id = p.id and sl.season = season_start()), league_for_xp(lifetime_xp(p.id))) = my_league
          when 'guild' then my_guild is not null and exists (select 1 from guild_members g where g.user_id = p.id and g.guild_id = my_guild)
          else true end
      group by p.id
    )
    select b.id, b.name, b.username, b.country, b.crest, b.league, b.xp, (rank() over (order by b.xp desc))::int
    from board b order by b.xp desc, b.reached asc, b.id limit least(p_limit, 100000);
end $$;

-- Live rankings: the app refreshes the board as soon as your own server-checked XP lands.
-- Row-level security still applies to realtime, so each user only ever receives their own rows.
do $$ begin
  begin alter publication supabase_realtime add table public.xp_events; exception when others then null; end;
end $$;
