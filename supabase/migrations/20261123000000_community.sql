-- Multiplayer community: public player cards, seasonal leagues, rankings, friends, follows,
-- guilds, activity feed, interest servers, community events and direct messages.
-- Rules that hold everywhere:
--   * Competitive XP comes only from xp_events (written by award_xp with the daily cap).
--   * Private sources (reflections, resets) never count, private profiles never appear.
--   * Blocked users never see each other. Nothing here can be bought.

-- ---- Public player card --------------------------------------------------------------
alter table public.profiles
  add column username text unique check (username ~ '^[a-z0-9_]{3,20}$'),
  add column country text check (country ~ '^[A-Z]{2}$'),
  add column bio text not null default '' check (length(bio) <= 160),
  add column crest jsonb not null default '{}'::jsonb, -- level, rank, title, frame, top paths, achievements, challenges
  add column share_stats boolean not null default true,
  add column dm_policy text not null default 'friends' check (dm_policy in ('everyone', 'friends', 'nobody')),
  add column last_active timestamptz;

-- ---- Helpers (security definer so policies can use them without recursion) --------------
create or replace function public.is_blocked(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from blocks where (user_id = a and blocked_id = b) or (user_id = b and blocked_id = a))
$$;

create table public.friendships (
  user_a uuid not null references auth.users on delete cascade,
  user_b uuid not null references auth.users on delete cascade,
  requested_by uuid not null references auth.users on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  partner boolean not null default false, -- accountability partners
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b)
);

create or replace function public.is_friend(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from friendships where user_a = least(a, b) and user_b = greatest(a, b) and status = 'accepted')
$$;

-- ---- Seasons and leagues ------------------------------------------------------------------
-- A season is a calendar month (UTC). Your league is fixed for the season: it comes from how
-- you finished last season (top 20% promote, bottom 20% drop, only in boards of 5+ players),
-- or from your lifetime XP the first time. Beginners therefore compete with beginners.
create or replace function public.season_start(d date default (now() at time zone 'utc')::date) returns date language sql immutable as $$
  select date_trunc('month', d)::date
$$;

create or replace function public.league_for_xp(x int) returns text language sql immutable as $$
  select case when x >= 32000 then 'legend' when x >= 20000 then 'master' when x >= 12000 then 'diamond' when x >= 7000 then 'platinum'
    when x >= 3500 then 'gold' when x >= 1500 then 'silver' when x >= 500 then 'bronze' else 'rookie' end
$$;

create or replace function public.league_index(l text) returns int language sql immutable as $$
  select array_position(array['rookie','bronze','silver','gold','platinum','diamond','master','legend'], l) - 1
$$;

create table public.season_leagues (
  user_id uuid not null references auth.users on delete cascade,
  season date not null,
  league text not null,
  primary key (user_id, season)
);

create or replace function public.season_xp(uid uuid, s date) returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(amount), 0)::int from xp_events
  where user_id = uid and day >= s and day < (s + interval '1 month')::date and source not in ('reflection', 'reset')
$$;

-- Returns (and on first call of a season, assigns) a player's league.
create or replace function public.league_of(uid uuid) returns text language plpgsql security definer set search_path = public as $$
declare
  cur date := season_start();
  prev date := (season_start() - interval '1 month')::date;
  l text; prev_l text; pos int; n int; idx int;
begin
  select league into l from season_leagues where user_id = uid and season = cur;
  if l is not null then return l; end if;
  select league into prev_l from season_leagues where user_id = uid and season = prev;
  if prev_l is null then
    l := league_for_xp(coalesce((select sum(amount) from xp_events where user_id = uid and day < cur), 0)::int);
  else
    select count(*) into n from season_leagues where season = prev and league = prev_l;
    select r into pos from (
      select sl.user_id, rank() over (order by season_xp(sl.user_id, prev) desc) as r
      from season_leagues sl where sl.season = prev and sl.league = prev_l
    ) t where t.user_id = uid;
    idx := league_index(prev_l);
    if n >= 5 and pos <= ceil(n * 0.2) then idx := least(idx + 1, 7);
    elsif n >= 5 and pos > n - floor(n * 0.2) then idx := greatest(idx - 1, 0);
    end if;
    l := (array['rookie','bronze','silver','gold','platinum','diamond','master','legend'])[idx + 1];
  end if;
  insert into season_leagues (user_id, season, league) values (uid, cur, l) on conflict do nothing;
  return l;
end $$;

-- Last season's result for the signed-in player (for the season results screen).
create or replace function public.my_last_season() returns table (season date, league text, xp int, place int, players int, next_league text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare prev date := (season_start() - interval '1 month')::date;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  return query
    select prev, sl.league, season_xp(auth.uid(), prev),
      (select count(*)::int + 1 from season_leagues o where o.season = prev and o.league = sl.league and season_xp(o.user_id, prev) > season_xp(auth.uid(), prev)),
      (select count(*)::int from season_leagues o where o.season = prev and o.league = sl.league),
      league_of(auth.uid())
    from season_leagues sl where sl.user_id = auth.uid() and sl.season = prev;
end $$;

-- ---- Rankings -----------------------------------------------------------------------------
-- scope: global | country | friends | league | guild.   period: week | season | all
create or replace function public.leaderboard(p_scope text default 'global', p_period text default 'week', p_limit int default 100)
returns table (user_id uuid, name text, username text, country text, crest jsonb, league text, xp int, place int)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  since date := case p_period when 'week' then (now() at time zone 'utc')::date - 6 when 'season' then season_start() else '2000-01-01'::date end;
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
        coalesce(sum(x.amount), 0)::int as xp
      from profiles p
      join xp_events x on x.user_id = p.id and x.day >= since and x.source not in ('reflection', 'reset')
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
    from board b order by b.xp desc limit p_limit;
end $$;

-- The signed-in player's own place, even when outside the top of the board.
create or replace function public.my_place(p_scope text default 'global', p_period text default 'week')
returns table (place int, players int, xp int) language sql security definer set search_path = public as $$
  select l.place, (select count(*)::int from leaderboard(p_scope, p_period, 100000)), l.xp
  from leaderboard(p_scope, p_period, 100000) l where l.user_id = auth.uid()
$$;

-- ---- Friends, partners, follows -----------------------------------------------------------
create policy "see own friendships" on public.friendships for select using (auth.uid() in (user_a, user_b));
alter table public.friendships enable row level security;

create or replace function public.friend_request(target uuid) returns text language plpgsql security definer set search_path = public as $$
declare a uuid := least(auth.uid(), target); b uuid := greatest(auth.uid(), target); f friendships;
begin
  if auth.uid() is null or target = auth.uid() then raise exception 'not allowed'; end if;
  if is_blocked(auth.uid(), target) then raise exception 'not allowed'; end if;
  select * into f from friendships where user_a = a and user_b = b;
  if f.status = 'accepted' then return 'friends'; end if;
  if f.status = 'pending' and f.requested_by <> auth.uid() then
    update friendships set status = 'accepted' where user_a = a and user_b = b; return 'friends';
  end if;
  if (select count(*) from friendships where requested_by = auth.uid() and status = 'pending' and created_at > now() - interval '1 day') >= 30 then raise exception 'too many requests today'; end if;
  insert into friendships (user_a, user_b, requested_by) values (a, b, auth.uid()) on conflict do nothing;
  return 'requested';
end $$;

create or replace function public.friend_respond(other uuid, accept boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if accept then
    update friendships set status = 'accepted' where user_a = least(auth.uid(), other) and user_b = greatest(auth.uid(), other) and requested_by = other;
  else
    delete from friendships where user_a = least(auth.uid(), other) and user_b = greatest(auth.uid(), other);
  end if;
end $$;

create or replace function public.friend_set_partner(other uuid, on_off boolean) returns void language sql security definer set search_path = public as $$
  update friendships set partner = on_off where user_a = least(auth.uid(), other) and user_b = greatest(auth.uid(), other) and status = 'accepted'
$$;

create table public.follows (
  follower uuid not null references auth.users on delete cascade,
  followee uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower, followee),
  check (follower <> followee)
);
alter table public.follows enable row level security;
create policy "manage own follows" on public.follows for all using (auth.uid() = follower) with check (auth.uid() = follower and not public.is_blocked(follower, followee));
create policy "see who follows me" on public.follows for select using (auth.uid() = followee);

-- ---- Guilds ---------------------------------------------------------------------------------
create table public.guilds (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(name) between 3 and 32),
  emblem text not null default 'shield',
  color text not null default '#1E56F0' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  description text not null default '' check (length(description) <= 280),
  leader uuid not null references auth.users on delete cascade,
  open boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.guild_members (
  guild_id uuid not null references public.guilds on delete cascade,
  user_id uuid not null unique references auth.users on delete cascade, -- one guild per player
  role text not null default 'member' check (role in ('leader', 'officer', 'member')),
  joined_at timestamptz not null default now(),
  primary key (guild_id, user_id)
);
create table public.guild_invites (
  guild_id uuid not null references public.guilds on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  invited_by uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (guild_id, user_id)
);
create table public.guild_goals (
  id bigint generated always as identity primary key,
  guild_id uuid not null references public.guilds on delete cascade,
  title text not null check (length(title) between 3 and 80),
  target_xp int not null check (target_xp between 100 and 1000000),
  season date not null default public.season_start(),
  created_by uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.guilds enable row level security;
alter table public.guild_members enable row level security;
alter table public.guild_invites enable row level security;
alter table public.guild_goals enable row level security;

create or replace function public.guild_of(uid uuid) returns uuid language sql stable security definer set search_path = public as $$
  select guild_id from guild_members where user_id = uid
$$;

create policy "read guilds" on public.guilds for select to authenticated using (true);
create policy "leader edits guild" on public.guilds for update using (auth.uid() = leader) with check (auth.uid() = leader);
create policy "read guild members" on public.guild_members for select to authenticated using (true);
create policy "see my invites" on public.guild_invites for select using (auth.uid() = user_id or public.guild_of(auth.uid()) = guild_id);
create policy "read guild goals" on public.guild_goals for select to authenticated using (true);
create policy "officers add goals" on public.guild_goals for insert with check (
  auth.uid() = created_by and exists (select 1 from public.guild_members m where m.user_id = auth.uid() and m.guild_id = guild_goals.guild_id and m.role in ('leader', 'officer')));

create or replace function public.guild_create(p_name text, p_emblem text, p_color text, p_description text, p_open boolean) returns uuid
language plpgsql security definer set search_path = public as $$
declare g uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if guild_of(auth.uid()) is not null then raise exception 'leave your guild first'; end if;
  insert into guilds (name, emblem, color, description, leader, open) values (trim(p_name), p_emblem, p_color, p_description, auth.uid(), p_open) returning id into g;
  insert into guild_members (guild_id, user_id, role) values (g, auth.uid(), 'leader');
  return g;
end $$;

create or replace function public.guild_join(g uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if guild_of(auth.uid()) is not null then raise exception 'leave your guild first'; end if;
  if not (select open from guilds where id = g) and not exists (select 1 from guild_invites where guild_id = g and user_id = auth.uid()) then raise exception 'invite only'; end if;
  if (select count(*) from guild_members where guild_id = g) >= 50 then raise exception 'guild is full'; end if;
  insert into guild_members (guild_id, user_id) values (g, auth.uid());
  delete from guild_invites where guild_id = g and user_id = auth.uid();
end $$;

create or replace function public.guild_leave() returns void language plpgsql security definer set search_path = public as $$
declare g uuid := guild_of(auth.uid()); next_leader uuid;
begin
  if g is null then return; end if;
  delete from guild_members where user_id = auth.uid();
  if (select leader from guilds where id = g) = auth.uid() then
    select user_id into next_leader from guild_members where guild_id = g order by (role = 'officer') desc, joined_at limit 1;
    if next_leader is null then delete from guilds where id = g;
    else update guilds set leader = next_leader where id = g; update guild_members set role = 'leader' where user_id = next_leader; end if;
  end if;
end $$;

create or replace function public.guild_invite(target uuid) returns void language plpgsql security definer set search_path = public as $$
declare g uuid := guild_of(auth.uid());
begin
  if g is null or is_blocked(auth.uid(), target) then raise exception 'not allowed'; end if;
  insert into guild_invites (guild_id, user_id, invited_by) values (g, target, auth.uid()) on conflict do nothing;
end $$;

-- Guild ranking by members' seasonal XP; guild level grows with lifetime member XP.
create or replace function public.guild_board(p_limit int default 50)
returns table (guild_id uuid, name text, emblem text, color text, members int, season_xp int, level int, place int)
language sql stable security definer set search_path = public as $$
  with t as (
    select g.id, g.name, g.emblem, g.color, count(m.user_id)::int as members,
      coalesce(sum(season_xp(m.user_id, season_start())), 0)::int as sxp,
      coalesce(sum(lifetime_xp(m.user_id)), 0)::int as lxp
    from guilds g join guild_members m on m.guild_id = g.id group by g.id
  )
  select id, name, emblem, color, members, sxp, (1 + floor(sqrt(lxp / 500.0)))::int, (rank() over (order by sxp desc))::int
  from t order by sxp desc limit p_limit
$$;

-- ---- Activity feed -----------------------------------------------------------------------------
create table public.activity (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('level', 'rank', 'achievement', 'boss', 'missions_done', 'challenge', 'guild', 'post', 'joined')),
  body text not null check (length(body) between 1 and 500),
  data jsonb not null default '{}'::jsonb,
  visibility text not null default 'friends' check (visibility in ('public', 'friends')),
  created_at timestamptz not null default now()
);
create table public.activity_reactions (
  activity_id bigint not null references public.activity on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  emoji text not null check (emoji in ('fire', 'strong', 'clap', 'heart')),
  primary key (activity_id, user_id)
);
create table public.activity_comments (
  id bigint generated always as identity primary key,
  activity_id bigint not null references public.activity on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  body text not null check (length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
alter table public.activity enable row level security;
alter table public.activity_reactions enable row level security;
alter table public.activity_comments enable row level security;

create or replace function public.can_see_activity(a bigint) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from activity x join profiles p on p.id = x.user_id where x.id = a
    and (x.user_id = auth.uid() or (not p.private_profile and not is_blocked(auth.uid(), x.user_id)
      and (x.visibility = 'public' or is_friend(auth.uid(), x.user_id)))))
$$;

create policy "see allowed activity" on public.activity for select to authenticated using (public.can_see_activity(id));
create policy "delete own activity" on public.activity for delete using (auth.uid() = user_id);
create policy "see reactions" on public.activity_reactions for select to authenticated using (public.can_see_activity(activity_id));
create policy "react" on public.activity_reactions for all using (auth.uid() = user_id) with check (auth.uid() = user_id and public.can_see_activity(activity_id));
create policy "see comments" on public.activity_comments for select to authenticated using (public.can_see_activity(activity_id) and not public.is_blocked(auth.uid(), user_id));
create policy "comment" on public.activity_comments for insert with check (auth.uid() = user_id and public.can_see_activity(activity_id));
create policy "delete own comment" on public.activity_comments for delete using (auth.uid() = user_id);

-- Posting goes through a function: whitelisted kinds, 20 posts a day at most.
create or replace function public.post_activity(p_kind text, p_body text, p_data jsonb, p_visibility text) returns bigint
language plpgsql security definer set search_path = public as $$
declare i bigint;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if (select count(*) from activity where user_id = auth.uid() and created_at > now() - interval '1 day') >= 20 then return null; end if;
  insert into activity (user_id, kind, body, data, visibility) values (auth.uid(), p_kind, p_body, coalesce(p_data, '{}'::jsonb), p_visibility) returning id into i;
  return i;
end $$;

-- ---- Interest servers (Discord-style) ---------------------------------------------------------
create table public.server_members (
  server_id text not null,
  user_id uuid not null references auth.users on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (server_id, user_id)
);
alter table public.server_members enable row level security;
create policy "join servers" on public.server_members for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Real member counts and who was active in the last 10 minutes.
create or replace function public.server_stats() returns table (server_id text, members int, active int, messages_today int)
language sql stable security definer set search_path = public as $$
  select s.server_id, count(*)::int,
    count(*) filter (where p.last_active > now() - interval '10 minutes')::int,
    (select count(*)::int from community_messages c where c.community_id = s.server_id and c.created_at > now() - interval '1 day' and not c.hidden)
  from server_members s join profiles p on p.id = s.user_id group by s.server_id
$$;

-- Interest servers are open to everyone (Advanced Players needs 7,000 XP); guild chats are
-- for guild members only; the old rank communities keep their XP gates.
create or replace function public.community_min_xp(cid text) returns int language sql immutable as $$
  select case cid when 'camp' then 0 when 'rise' then 500 when 'hall' then 1500 when 'den' then 3500
    when 'circle' then 7000 when 'masters' then 12000 when 'legends' then 20000
    when 'advanced' then 7000
    when 'global' then 0 when 'fitness' then 0 when 'gym' then 0 when 'calisthenics' then 0 when 'discipline' then 0
    when 'intelligence' then 0 when 'productivity' then 0 when 'business' then 0 when 'confidence' then 0
    when 'spiritual' then 0 when 'winter-arc' then 0 when 'beginners' then 0
    else 2147483647 end
$$;

create or replace function public.can_use_room(cid text) returns boolean language sql stable security definer set search_path = public as $$
  select case when cid like 'guild:%' then guild_of(auth.uid())::text = substr(cid, 7)
    else lifetime_xp(auth.uid()) >= community_min_xp(cid) end
$$;

drop policy "read unlocked communities" on public.community_messages;
drop policy "post in unlocked communities" on public.community_messages;
create policy "read rooms I can use" on public.community_messages for select
  using (not hidden and public.can_use_room(community_id) and not public.is_blocked(auth.uid(), user_id));
create policy "post in rooms I can use" on public.community_messages for insert
  with check (auth.uid() = user_id and public.can_use_room(community_id));

-- ---- Community events ---------------------------------------------------------------------------
create table public.events (
  id text primary key,
  title text not null,
  description text not null,
  rules text[] not null default '{}',
  starts date not null,
  ends date not null,
  kind text not null default 'solo' check (kind in ('solo', 'guild')),
  sources text[] not null default '{}', -- which XP sources count ('{}' = all except private ones)
  reward text not null default ''
);
create table public.event_participants (
  event_id text not null references public.events on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
alter table public.events enable row level security;
alter table public.event_participants enable row level security;
create policy "read events" on public.events for select to authenticated using (true);
create policy "join events" on public.event_participants for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create or replace function public.event_board(p_event text) returns table (user_id uuid, name text, guild_id uuid, xp int, place int, participants int)
language sql stable security definer set search_path = public as $$
  with e as (select * from events where id = p_event),
  t as (
    select ep.user_id, p.name, guild_of(ep.user_id) as guild_id,
      coalesce((select sum(x.amount) from xp_events x, e where x.user_id = ep.user_id and x.day between e.starts and e.ends
        and x.source not in ('reflection', 'reset') and (cardinality(e.sources) = 0 or x.source = any(e.sources))), 0)::int as xp
    from event_participants ep join profiles p on p.id = ep.user_id
    where ep.event_id = p_event and not p.private_profile and not is_blocked(auth.uid(), ep.user_id)
  )
  select user_id, name, guild_id, xp, (rank() over (order by xp desc))::int, (select count(*)::int from event_participants where event_id = p_event) from t order by xp desc limit 100
$$;

create or replace function public.event_counts() returns table (event_id text, participants int) language sql stable security definer set search_path = public as $$
  select event_id, count(*)::int from event_participants group by event_id
$$;

insert into public.events (id, title, description, rules, starts, ends, kind, sources, reward) values
  ('discipline-7-2026-11', '7-Day Discipline Challenge', 'Complete at least one mission every day for a week.', array['Missions only count once a day', 'Rest days are allowed: 5 of 7 days wins', 'Never cut sleep to finish'], '2026-11-23', '2026-11-29', 'solo', array['habit','routine'], 'Discipline Week title'),
  ('winter-arc-2026', '30-Day Winter Arc', 'A month of steady progress across training, study and discipline.', array['Write your own contract', 'Check in daily', 'Missed days can be recovered'], '2026-12-01', '2026-12-30', 'solo', '{}', 'Winter Arc certificate'),
  ('fitness-2026-12', 'Global Fitness Challenge', 'Train three times a week for a month. Rest days count as training.', array['Workouts and training missions count', 'Pain means stop', 'No extra credit for overtraining'], '2026-12-01', '2026-12-31', 'solo', array['workout','habit'], 'Iron Month frame'),
  ('reading-2026-12', 'Reading Challenge', 'Read a little every day in December.', array['Reading sessions and finished books count', 'Any book, any pace'], '2026-12-01', '2026-12-31', 'solo', array['reading','milestone'], 'Bookworm title'),
  ('consistency-2026-12', 'Consistency Challenge', 'Show up most days. Small counts.', array['Every mission counts', 'Daily XP cap applies'], '2026-12-07', '2026-12-20', 'solo', '{}', 'Steady Flame effect'),
  ('guild-war-2026-12', 'Guild vs Guild', 'Guilds compete on total member XP for two weeks.', array['Join with your guild', 'Every member''s capped XP counts', 'Help teammates, don''t grind'], '2026-12-07', '2026-12-20', 'guild', '{}', 'Guild banner')
on conflict (id) do nothing;

-- ---- Direct messages ----------------------------------------------------------------------------
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  is_group boolean not null default false,
  name text check (name is null or length(name) between 1 and 40),
  created_by uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now()
);
create table public.conversation_members (
  conversation_id uuid not null references public.conversations on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  status text not null default 'active' check (status in ('active', 'request')), -- request = message request not yet accepted
  last_read timestamptz,
  primary key (conversation_id, user_id)
);
create table public.direct_messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.conversations on delete cascade,
  sender_id uuid not null references auth.users on delete cascade,
  kind text not null default 'text' check (kind in ('text', 'achievement', 'challenge', 'progress')),
  body text not null check (length(body) between 1 and 2000),
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table public.dm_reactions (
  message_id bigint not null references public.direct_messages on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  emoji text not null check (emoji in ('fire', 'strong', 'clap', 'heart')),
  primary key (message_id, user_id)
);
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.direct_messages enable row level security;
alter table public.dm_reactions enable row level security;

create or replace function public.in_conversation(c uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from conversation_members where conversation_id = c and user_id = auth.uid())
$$;

create policy "see my conversations" on public.conversations for select using (public.in_conversation(id));
create policy "see members" on public.conversation_members for select using (public.in_conversation(conversation_id));
create policy "update my membership" on public.conversation_members for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "leave conversation" on public.conversation_members for delete using (auth.uid() = user_id);
create policy "read messages" on public.direct_messages for select using (public.in_conversation(conversation_id) and not public.is_blocked(auth.uid(), sender_id));
create policy "send messages" on public.direct_messages for insert with check (
  auth.uid() = sender_id and exists (select 1 from public.conversation_members m where m.conversation_id = direct_messages.conversation_id and m.user_id = auth.uid() and m.status = 'active')
  and not exists (select 1 from public.conversation_members o where o.conversation_id = direct_messages.conversation_id and o.user_id <> auth.uid() and public.is_blocked(auth.uid(), o.user_id)));
create policy "see dm reactions" on public.dm_reactions for select using (exists (select 1 from public.direct_messages d where d.id = message_id and public.in_conversation(d.conversation_id)));
create policy "react to dms" on public.dm_reactions for all using (auth.uid() = user_id) with check (auth.uid() = user_id and exists (select 1 from public.direct_messages d where d.id = message_id and public.in_conversation(d.conversation_id)));

-- Start (or reopen) a one-to-one chat. Respects the other player's DM setting and blocks;
-- strangers land in the other player's message requests.
create or replace function public.dm_start(target uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare c uuid; pol text; friends boolean;
begin
  if auth.uid() is null or target = auth.uid() or is_blocked(auth.uid(), target) then raise exception 'not allowed'; end if;
  select cm.conversation_id into c from conversation_members cm join conversations v on v.id = cm.conversation_id and not v.is_group
    where cm.user_id = auth.uid() and exists (select 1 from conversation_members o where o.conversation_id = cm.conversation_id and o.user_id = target) limit 1;
  if c is not null then return c; end if;
  select dm_policy into pol from profiles where id = target;
  friends := is_friend(auth.uid(), target);
  if pol = 'nobody' or (pol = 'friends' and not friends) then raise exception 'this player only accepts messages from friends'; end if;
  insert into conversations (created_by) values (auth.uid()) returning id into c;
  insert into conversation_members (conversation_id, user_id, status) values (c, auth.uid(), 'active'), (c, target, case when friends then 'active' else 'request' end);
  return c;
end $$;

create or replace function public.dm_group(p_name text, members uuid[]) returns uuid language plpgsql security definer set search_path = public as $$
declare c uuid; m uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if cardinality(members) > 20 then raise exception 'too many members'; end if;
  insert into conversations (is_group, name, created_by) values (true, p_name, auth.uid()) returning id into c;
  insert into conversation_members (conversation_id, user_id) values (c, auth.uid());
  foreach m in array members loop
    if is_friend(auth.uid(), m) then insert into conversation_members (conversation_id, user_id) values (c, m) on conflict do nothing; end if;
  end loop;
  return c;
end $$;

-- Inbox: conversations with the last message and unread count.
create or replace function public.dm_inbox() returns table (conversation_id uuid, is_group boolean, name text, other_id uuid, other_name text, status text, last_body text, last_at timestamptz, unread int)
language sql stable security definer set search_path = public as $$
  select v.id, v.is_group, v.name,
    (select o.user_id from conversation_members o where o.conversation_id = v.id and o.user_id <> auth.uid() limit 1),
    (select p.name from conversation_members o join profiles p on p.id = o.user_id where o.conversation_id = v.id and o.user_id <> auth.uid() limit 1),
    me.status,
    (select d.body from direct_messages d where d.conversation_id = v.id order by d.created_at desc limit 1),
    (select max(d.created_at) from direct_messages d where d.conversation_id = v.id),
    (select count(*)::int from direct_messages d where d.conversation_id = v.id and d.sender_id <> auth.uid() and (me.last_read is null or d.created_at > me.last_read))
  from conversations v join conversation_members me on me.conversation_id = v.id and me.user_id = auth.uid()
  order by 8 desc nulls last
$$;

-- ---- Safety -------------------------------------------------------------------------------------------
alter table public.reports
  add column reported_user uuid references auth.users on delete cascade,
  add column dm_message_id bigint references public.direct_messages on delete set null,
  add column activity_id bigint references public.activity on delete set null;

-- Blocking someone also ends any friendship and guild invites between you.
create or replace function public.block_player(target uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or target = auth.uid() then raise exception 'not allowed'; end if;
  insert into blocks (user_id, blocked_id) values (auth.uid(), target) on conflict do nothing;
  delete from friendships where user_a = least(auth.uid(), target) and user_b = greatest(auth.uid(), target);
  delete from follows where (follower = auth.uid() and followee = target) or (follower = target and followee = auth.uid());
end $$;

-- Public player card for profiles (respects privacy and share settings).
create or replace function public.player_card(target uuid) returns table (id uuid, name text, username text, country text, bio text, crest jsonb, league text, guild_id uuid, guild_name text, is_friend boolean, friend_status text, partner boolean, following boolean, season_xp int, last_active timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.username, p.country, p.bio, case when p.share_stats or p.id = auth.uid() then p.crest else '{}'::jsonb end,
    coalesce((select sl.league from season_leagues sl where sl.user_id = p.id and sl.season = season_start()), league_for_xp(lifetime_xp(p.id))),
    guild_of(p.id), (select g.name from guilds g where g.id = guild_of(p.id)),
    is_friend(auth.uid(), p.id),
    (select case when f.status = 'accepted' then 'friends' when f.requested_by = auth.uid() then 'sent' else 'received' end from friendships f where f.user_a = least(auth.uid(), p.id) and f.user_b = greatest(auth.uid(), p.id)),
    coalesce((select f.partner from friendships f where f.user_a = least(auth.uid(), p.id) and f.user_b = greatest(auth.uid(), p.id)), false),
    exists (select 1 from follows w where w.follower = auth.uid() and w.followee = p.id),
    case when p.share_stats or p.id = auth.uid() then season_xp(p.id, season_start()) else null end,
    p.last_active
  from profiles p where p.id = target and (not p.private_profile or p.id = auth.uid()) and not is_blocked(auth.uid(), p.id)
$$;

-- Friends list with requests, for the friends screen.
create or replace function public.my_friends() returns table (id uuid, name text, crest jsonb, status text, incoming boolean, partner boolean, week_xp int, last_active timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.crest, f.status, f.requested_by <> auth.uid(), f.partner,
    coalesce((select sum(x.amount) from xp_events x where x.user_id = p.id and x.day >= (now() at time zone 'utc')::date - 6 and x.source not in ('reflection', 'reset')), 0)::int,
    p.last_active
  from friendships f join profiles p on p.id = case when f.user_a = auth.uid() then f.user_b else f.user_a end
  where auth.uid() in (f.user_a, f.user_b)
$$;

-- Player search by username or name (for adding friends).
create or replace function public.find_players(q text) returns table (id uuid, name text, username text, crest jsonb)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.username, p.crest from profiles p
  where length(trim(q)) >= 2 and not p.private_profile and p.id <> auth.uid() and not is_blocked(auth.uid(), p.id)
    and (p.username ilike trim(q) || '%' or p.name ilike '%' || trim(q) || '%')
  limit 20
$$;

-- Boss rewards are bonus XP like milestones (capped at 300, once per boss).
create or replace function public.award_xp(p_amount int, p_label text, p_source text, p_ref text)
returns int language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'utc')::date;
  earned int;
  granted int;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_source not in ('habit','task','routine','milestone','goal','quest','weekly','checkin','reflection','comeback','workout','focus','reading','reset','boss') then raise exception 'bad source'; end if;
  if exists (select 1 from xp_events where user_id = auth.uid() and ref = p_ref) then return 0; end if;
  select coalesce(sum(amount), 0) into earned from xp_events where user_id = auth.uid() and day = today and source not in ('milestone','goal','boss');
  granted := case when p_source in ('milestone','goal') then least(p_amount, 150) when p_source = 'boss' then least(p_amount, 300) else greatest(0, least(p_amount, 300 - earned)) end;
  if granted > 0 then
    insert into xp_events (user_id, amount, label, source, ref) values (auth.uid(), granted, p_label, p_source, p_ref);
  end if;
  return granted;
end $$;

-- Only signed-in players can call the social functions.
do $$ declare f text; begin
  foreach f in array array['leaderboard(text,text,int)','my_place(text,text)','my_last_season()','league_of(uuid)','friend_request(uuid)','friend_respond(uuid,boolean)','friend_set_partner(uuid,boolean)',
    'guild_create(text,text,text,text,boolean)','guild_join(uuid)','guild_leave()','guild_invite(uuid)','guild_board(int)','post_activity(text,text,jsonb,text)','server_stats()',
    'event_board(text)','event_counts()','dm_start(uuid)','dm_group(text,uuid[])','dm_inbox()','block_player(uuid)','player_card(uuid)','my_friends()','find_players(text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

alter publication supabase_realtime add table public.direct_messages;
alter publication supabase_realtime add table public.activity;
