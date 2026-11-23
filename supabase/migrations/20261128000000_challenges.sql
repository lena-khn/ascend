-- Member-created community challenges: shared streaks, live leaderboards, teams, rewards,
-- automatic announcements, proof review and fair-play rules.
--
-- Builds on `events` (official challenges keep working: track = 'xp', progress from XP).
-- Member challenges use check-ins (track <> 'xp'). Rules that hold everywhere:
--   * One completion per person per day (or per period) per challenge; only the server writes them.
--   * Check-ins never pay XP. Completion XP is capped (≤ 300, ≤ 10 per required day, ≤ 300 per week
--     across all challenges) and only paid when a challenge has 3+ participants (no solo farming).
--   * Habit/workout completions are "verified" when the app's own activity log (server-checked XP)
--     has a matching entry that day; proof submissions stay "pending" until the creator approves.
--   * Rest days never break a streak. Teams are ranked by average consistency, not size.
--   * Creating, joining, teams, streaks and rewards are free for everyone.

-- =================================================================================================
-- Challenge definition (extends events)
-- =================================================================================================
alter table public.events drop constraint if exists events_kind_check;
alter table public.events add constraint events_kind_check check (kind in ('solo', 'guild', 'team'));
alter table public.events
  add column if not exists created_by uuid references auth.users on delete set null,
  add column if not exists visibility text not null default 'public',
  add column if not exists track text not null default 'xp',
  add column if not exists frequency text not null default 'daily',
  add column if not exists per_week int not null default 1,
  add column if not exists rest_days int[] not null default '{}',
  add column if not exists min_minutes int not null default 0,
  add column if not exists requires_proof boolean not null default false,
  add column if not exists proof_rule text not null default '',
  add column if not exists max_participants int,
  add column if not exists streak_rule text not null default 'percent',
  add column if not exists streak_percent int not null default 80,
  add column if not exists streak_target int not null default 1,
  add column if not exists xp_reward int not null default 0,
  add column if not exists milestones int[] not null default '{7,14,21,30,60,90}',
  add column if not exists status text not null default 'active',
  add column if not exists hidden boolean not null default false,
  add column if not exists template text,
  add column if not exists created_at timestamptz not null default now();
alter table public.events drop constraint if exists events_challenge_check;
alter table public.events add constraint events_challenge_check check (
  visibility in ('public', 'private', 'invite') and track in ('xp', 'checkin', 'habit', 'workout', 'timed', 'proof', 'reflection')
  and frequency in ('daily', 'weekly') and per_week between 1 and 7 and min_minutes between 0 and 600
  and length(proof_rule) <= 300 and (max_participants is null or max_participants between 2 and 100000)
  and streak_rule in ('all', 'percent', 'total') and streak_percent between 1 and 100 and streak_target >= 1
  and xp_reward between 0 and 300 and status in ('active', 'cancelled') and cardinality(rest_days) <= 3
  and length(title) between 3 and 60 and length(description) <= 600 and ends >= starts and ends - starts <= 365);

alter table public.event_participants
  add column if not exists team_id uuid,
  add column if not exists left_at timestamptz,
  add column if not exists removed boolean not null default false;

create table if not exists public.challenge_teams (
  id uuid primary key default gen_random_uuid(),
  event_id text not null references public.events on delete cascade,
  name text not null check (length(name) between 2 and 30),
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists challenge_teams_name_idx on public.challenge_teams (event_id, lower(name));

create table if not exists public.challenge_invites (
  event_id text not null references public.events on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  invited_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

-- One completion per person per day. Written only by challenge_checkin() / challenge_review().
create table if not exists public.challenge_checkins (
  event_id text not null references public.events on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  minutes int not null default 0 check (minutes between 0 and 1440),
  note text not null default '' check (length(note) <= 500),
  proof_path text,
  status text not null default 'valid' check (status in ('valid', 'pending', 'approved', 'rejected')),
  verified boolean not null default false, -- backed by a matching server-checked activity record
  reviewed_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id, day)
);
create index if not exists challenge_checkins_day_idx on public.challenge_checkins (event_id, day);

-- Rewards and announcement bookkeeping (each is earned at most once).
create table if not exists public.challenge_awards (
  user_id uuid not null references auth.users on delete cascade,
  event_id text not null references public.events on delete cascade,
  kind text not null, -- 'day_7', 'day_14', … 'complete', 'team_complete'
  xp int not null default 0,
  awarded_at timestamptz not null default now(),
  primary key (user_id, event_id, kind)
);
create table if not exists public.challenge_group_marks (
  event_id text not null references public.events on delete cascade,
  team_key text not null default '', -- '' = whole challenge, otherwise team id
  milestone int not null,
  reached_at timestamptz not null default now(),
  primary key (event_id, team_key, milestone)
);
create table if not exists public.challenge_leaders (
  event_id text primary key references public.events on delete cascade,
  user_id uuid references auth.users on delete set null,
  since timestamptz not null default now()
);

alter table public.challenge_teams enable row level security;
alter table public.challenge_invites enable row level security;
alter table public.challenge_checkins enable row level security;
alter table public.challenge_awards enable row level security;
alter table public.challenge_group_marks enable row level security;
alter table public.challenge_leaders enable row level security;
revoke insert, update, delete on public.challenge_teams, public.challenge_invites, public.challenge_checkins, public.challenge_awards,
  public.challenge_group_marks, public.challenge_leaders from authenticated, anon;
revoke insert, update, delete on public.events from authenticated, anon;
revoke insert, update, delete on public.event_participants from authenticated, anon;

-- Participants' public progress (notes and proof files are readable only through review functions).
revoke select on public.challenge_checkins from authenticated, anon;
grant select (event_id, user_id, day, minutes, status, verified, created_at) on public.challenge_checkins to authenticated;

alter table public.profiles add column if not exists share_achievements boolean not null default true;
grant insert (share_achievements), update (share_achievements) on public.profiles to authenticated;

-- Own settings now include whether achievements are shared.
drop function if exists public.my_profile();
create or replace function public.my_profile() returns table (id uuid, name text, username text, country text, bio text, private_profile boolean, share_stats boolean,
  dm_policy text, show_online boolean, read_receipts boolean, typing_indicators boolean, interests text[], notify_prefs jsonb, role text, push_enabled boolean, push_messages boolean, avatar_path text,
  share_achievements boolean)
language sql stable security definer set search_path = public as $$
  select id, name, username, country, bio, private_profile, share_stats, dm_policy, show_online, read_receipts, typing_indicators, interests, notify_prefs, role, push_enabled, push_messages, avatar_path,
    share_achievements
  from profiles where id = auth.uid()
$$;
revoke all on function public.my_profile() from public, anon;
grant execute on function public.my_profile() to authenticated;

-- =================================================================================================
-- Helpers
-- =================================================================================================
create or replace function public.utc_today() returns date language sql stable as $$ select (now() at time zone 'utc')::date $$;

create or replace function public.challenge_member(p_event text, uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from event_participants p where p.event_id = p_event and p.user_id = uid and p.left_at is null and not p.removed)
$$;

create or replace function public.can_see_challenge(p_event text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from events e where e.id = p_event and (
    e.created_by = auth.uid() or is_mod(auth.uid()) or
    (not e.hidden and (e.visibility = 'public'
      or exists (select 1 from event_participants p where p.event_id = e.id and p.user_id = auth.uid())
      or exists (select 1 from challenge_invites i where i.event_id = e.id and i.user_id = auth.uid())))))
$$;

drop policy if exists "read events" on public.events;
create policy "read visible challenges" on public.events for select to authenticated using (public.can_see_challenge(id));
create policy "participants read check-ins" on public.challenge_checkins for select to authenticated using (public.can_see_challenge(event_id));
create policy "read teams" on public.challenge_teams for select to authenticated using (public.can_see_challenge(event_id));
create policy "see my invites" on public.challenge_invites for select using (auth.uid() = user_id or auth.uid() = invited_by);
create policy "read awards" on public.challenge_awards for select to authenticated using (true);

-- Is `d` a scheduled day of the challenge (inside the dates and not a rest day)?
create or replace function public.challenge_scheduled(e events, d date) returns boolean language sql immutable as $$
  select d between e.starts and e.ends and not (extract(dow from d)::int = any(e.rest_days))
$$;

-- Did this person complete day d? (xp track: a qualifying server-checked XP event; otherwise a valid check-in.)
create or replace function public.challenge_did(e events, uid uuid, d date) returns boolean language sql stable security definer set search_path = public as $$
  select case when e.track = 'xp' then exists (select 1 from xp_events x where x.user_id = uid and x.day = d and x.source not in ('reflection', 'reset')
      and (cardinality(e.sources) = 0 or x.source = any(e.sources)))
    else exists (select 1 from challenge_checkins c where c.event_id = e.id and c.user_id = uid and c.day = d and c.status in ('valid', 'approved')) end
$$;

-- Periods: a day (daily challenges) or a Monday-based week (weekly challenges), up to today.
create or replace function public.challenge_periods(e events, upto date) returns table (p_start date, p_end date) language sql stable as $$
  select g::date, case when e.frequency = 'weekly' then least(g::date + 6, e.ends) else g::date end
  from generate_series(case when e.frequency = 'weekly' then date_trunc('week', e.starts)::date else e.starts end,
                       least(upto, e.ends), case when e.frequency = 'weekly' then interval '7 days' else interval '1 day' end) g
  where e.frequency = 'weekly' or challenge_scheduled(e, g::date)
$$;

-- Did this person meet the requirement in a period?
create or replace function public.challenge_met(e events, uid uuid, p_start date, p_end date) returns boolean language sql stable security definer set search_path = public as $$
  select case when e.frequency = 'weekly'
    then (select count(*) from generate_series(greatest(p_start, e.starts), least(p_end, e.ends), interval '1 day') d
          where challenge_scheduled(e, d::date) and challenge_did(e, uid, d::date)) >= e.per_week
    else challenge_did(e, uid, p_start) end
$$;

-- Required completions to finish (days for daily challenges, total completions for weekly ones).
create or replace function public.challenge_required(e events) returns int language sql stable as $$
  select case when e.required_days > 0 then e.required_days
    when e.frequency = 'weekly' then greatest(1, ((e.ends - e.starts + 1) / 7) * e.per_week)
    else (select count(*)::int from generate_series(e.starts, e.ends, interval '1 day') d where challenge_scheduled(e, d::date)) end
$$;

-- Personal progress: completions, current/best streak (in periods), pending proofs, today.
create or replace function public.challenge_person(e events, uid uuid) returns table (done int, pending int, streak int, best int, today_done boolean, verified int)
language plpgsql stable security definer set search_path = public as $$
declare t date := utc_today(); r record; run int := 0; cur int := 0; b int := 0; first boolean := true;
begin
  done := case when e.track = 'xp' then (select count(distinct x.day)::int from xp_events x where x.user_id = uid and x.day between e.starts and least(e.ends, t)
                and x.source not in ('reflection', 'reset') and (cardinality(e.sources) = 0 or x.source = any(e.sources)))
          else (select count(*)::int from challenge_checkins c where c.event_id = e.id and c.user_id = uid and c.status in ('valid', 'approved') and c.day <= t + 1) end;
  pending := (select count(*)::int from challenge_checkins c where c.event_id = e.id and c.user_id = uid and c.status = 'pending');
  verified := (select count(*)::int from challenge_checkins c where c.event_id = e.id and c.user_id = uid and c.status in ('valid', 'approved') and (c.verified or c.status = 'approved'));
  today_done := case when e.frequency = 'weekly' then challenge_met(e, uid, date_trunc('week', t)::date, date_trunc('week', t)::date + 6) else challenge_did(e, uid, t) end;
  -- Walk periods newest first for the current streak; an unfinished current period doesn't break it.
  for r in select * from challenge_periods(e, t) order by p_start desc loop
    if challenge_met(e, uid, r.p_start, r.p_end) then cur := cur + 1;
    elsif first and r.p_end >= t then null; -- today / this week still open
    else exit; end if;
    first := false;
  end loop;
  streak := cur;
  for r in select * from challenge_periods(e, t) order by p_start loop
    if challenge_met(e, uid, r.p_start, r.p_end) then run := run + 1; b := greatest(b, run); else if r.p_end < t then run := 0; end if; end if;
  end loop;
  best := b;
  return next;
end $$;

-- Shared streak for the whole challenge or one team, following the challenge's rule.
create or replace function public.challenge_group(p_event text, p_team uuid default null)
returns table (current int, best int, success_days int, period_no int, periods_total int, members int, done_now int, needed_now int, rule text, next_milestone int)
language plpgsql stable security definer set search_path = public as $$
declare e events; t date := utc_today(); r record; n int; d int; need int; ok boolean; run int := 0; b int := 0; tot int := 0; cur int := 0; first boolean := true; cnt int := 0;
begin
  select * into e from events where id = p_event;
  if e.id is null then return; end if;
  for r in select * from challenge_periods(e, t) order by p_start desc loop
    select count(*)::int, count(*) filter (where challenge_met(e, p.user_id, r.p_start, r.p_end))::int into n, d
    from event_participants p where p.event_id = e.id and not p.removed and p.joined_at::date <= r.p_end
      and (p.left_at is null or p.left_at::date > r.p_start) and (p_team is null or p.team_id = p_team);
    need := case e.streak_rule when 'all' then n when 'percent' then ceil(n * e.streak_percent / 100.0)::int else e.streak_target end;
    ok := n > 0 and d >= greatest(need, 1);
    if first then members := n; done_now := d; needed_now := greatest(need, 1); end if;
    if ok then cur := cur + 1; elsif first and r.p_end >= t then null; else first := false; exit; end if;
    first := false;
  end loop;
  current := cur;
  for r in select * from challenge_periods(e, t) order by p_start loop
    cnt := cnt + 1;
    select count(*)::int, count(*) filter (where challenge_met(e, p.user_id, r.p_start, r.p_end))::int into n, d
    from event_participants p where p.event_id = e.id and not p.removed and p.joined_at::date <= r.p_end
      and (p.left_at is null or p.left_at::date > r.p_start) and (p_team is null or p.team_id = p_team);
    need := case e.streak_rule when 'all' then n when 'percent' then ceil(n * e.streak_percent / 100.0)::int else e.streak_target end;
    if n > 0 and d >= greatest(need, 1) then run := run + 1; tot := tot + 1; b := greatest(b, run); elsif r.p_end < t then run := 0; end if;
  end loop;
  best := b; success_days := tot; period_no := cnt;
  periods_total := (select count(*)::int from challenge_periods(e, e.ends));
  rule := case e.streak_rule when 'all' then 'Everyone completes' when 'percent' then e.streak_percent || '% of members complete' else 'Group reaches ' || e.streak_target || ' completions' end;
  next_milestone := (select min(m) from unnest(e.milestones) m where m > cur);
  return next;
end $$;

-- =================================================================================================
-- Leaderboards
-- =================================================================================================
-- scope: overall | daily | friends
create or replace function public.challenge_board(p_event text, p_scope text default 'overall')
returns table (user_id uuid, name text, username text, crest jsonb, team_id uuid, team_name text, done int, pending int, streak int, best int,
  pct int, today_done boolean, completed boolean, verified int, next_milestone int, place int, is_me boolean)
language sql stable security definer set search_path = public as $$
  with e as (select * from events where id = p_event and can_see_challenge(p_event)),
  rows as (
    select p.user_id, pr.name, pr.username, case when pr.share_stats or pr.id = auth.uid() then pr.crest else '{}'::jsonb end as crest,
      p.team_id, t.name as team_name, x.*, challenge_required(e.*) as req,
      (select min(m) from unnest(e.milestones) m where m > x.done and m <= challenge_required(e.*)) as nm
    from e join event_participants p on p.event_id = e.id and p.left_at is null and not p.removed
    join profiles pr on pr.id = p.user_id
    left join challenge_teams t on t.id = p.team_id
    cross join lateral challenge_person(e.*, p.user_id) x
    where (not pr.private_profile or pr.id = auth.uid()) and not is_blocked(auth.uid(), p.user_id)
      and (p_scope <> 'friends' or p.user_id = auth.uid() or is_friend(auth.uid(), p.user_id))
  )
  select r.user_id, r.name, r.username, r.crest, r.team_id, r.team_name, r.done, r.pending, r.streak, r.best,
    least(100, (100.0 * r.done / greatest(r.req, 1))::int), r.today_done, r.done >= r.req, r.verified, r.nm,
    (case when p_scope = 'daily' then rank() over (order by r.today_done desc, r.streak desc, r.done desc)
          else rank() over (order by r.done desc, r.streak desc) end)::int, r.user_id = auth.uid()
  from rows r
  order by 16, r.name
  limit 500
$$;

-- Teams: fair scoring by average consistency (completions per member per elapsed period), not size.
create or replace function public.challenge_team_board(p_event text)
returns table (team_id uuid, name text, members int, completions int, consistency int, streak int, best int, place int, mine boolean)
language sql stable security definer set search_path = public as $$
  with e as (select * from events where id = p_event and can_see_challenge(p_event)),
  t as (
    select tm.id, tm.name,
      (select count(*)::int from event_participants p where p.event_id = tm.event_id and p.team_id = tm.id and p.left_at is null and not p.removed) as members,
      (select coalesce(sum(x.done), 0)::int from event_participants p cross join e cross join lateral challenge_person(e.*, p.user_id) x
        where p.event_id = tm.event_id and p.team_id = tm.id and p.left_at is null and not p.removed) as completions,
      (select count(*)::int from e, challenge_periods(e.*, utc_today())) as periods,
      g.current, g.best,
      exists (select 1 from event_participants p where p.event_id = tm.event_id and p.team_id = tm.id and p.user_id = auth.uid() and p.left_at is null) as mine
    from challenge_teams tm cross join lateral challenge_group(p_event, tm.id) g
    where tm.event_id = p_event and exists (select 1 from e)
  )
  select id, name, members, completions,
    case when members = 0 or periods = 0 then 0 else least(100, (100.0 * completions / (members * periods * (select case when frequency = 'weekly' then per_week else 1 end from e)))::int) end,
    current, best,
    (rank() over (order by case when members = 0 or periods = 0 then 0 else completions::numeric / (members * periods) end desc, current desc))::int, mine
  from t order by 8
$$;

-- =================================================================================================
-- Announcements, rewards and notifications (from real completions only)
-- =================================================================================================
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in ('friend_request', 'friend_accept', 'guild_invite', 'guild_request', 'comment', 'reply', 'reaction',
  'mention', 'group_added', 'challenge_invite', 'challenge_complete', 'moderation', 'appeal', 'follow', 'server_request', 'server_accept', 'rank_up', 'rank_passed',
  'challenge_milestone', 'challenge_overtaken', 'challenge_streak', 'challenge_nudge', 'challenge_joined', 'challenge_update', 'challenge_cancelled', 'challenge_review'));

create or replace function public.challenge_announce(e events, uid uuid, p_body text, p_data jsonb) returns void language plpgsql security definer set search_path = public as $$
begin
  -- Public challenges only, people who share achievements, and never private profiles.
  if e.visibility <> 'public' or e.hidden then return; end if;
  if not coalesce((select share_achievements and not private_profile from profiles where id = uid), false) then return; end if;
  if (select count(*) from activity where user_id = uid and kind = 'challenge' and created_at > now() - interval '1 day') >= 6 then return; end if;
  insert into activity (user_id, kind, body, data, visibility) values (uid, 'challenge', left(p_body, 500), p_data || jsonb_build_object('event_id', e.id, 'title', e.title), 'public');
end $$;

create or replace function public.challenge_award(e events, uid uuid, p_kind text, p_xp int) returns boolean language plpgsql security definer set search_path = public as $$
declare members int; given int := 0; week_xp int;
begin
  if exists (select 1 from challenge_awards where user_id = uid and event_id = e.id and kind = p_kind) then return false; end if;
  if p_xp > 0 then
    members := (select count(*) from event_participants where event_id = e.id and not removed);
    week_xp := (select coalesce(sum(amount), 0) from xp_events where user_id = uid and source = 'challenge' and day > utc_today() - 7);
    -- No XP farming: 3+ participants (official challenges excepted), ≤ 10 XP per required day, ≤ 300 per week.
    if e.created_by is null or members >= 3 then
      given := greatest(0, least(p_xp, 10 * challenge_required(e), 300 - week_xp, 300));
    end if;
    if given > 0 then
      insert into xp_events (user_id, amount, label, source, ref) values (uid, given, left('Challenge: ' || e.title, 120), 'challenge', 'challenge:' || e.id || ':' || p_kind)
        on conflict (user_id, ref) do nothing;
    end if;
  end if;
  insert into challenge_awards (user_id, event_id, kind, xp) values (uid, e.id, p_kind, given);
  return true;
end $$;

-- Everything that follows a valid completion: milestones, finishing, first place, shared streaks, nudges.
create or replace function public.challenge_after(p_event text, uid uuid) returns void language plpgsql security definer set search_path = public as $$
declare e events; me record; req int; m int; who text; leader uuid; prev uuid; g record; tk text; tm uuid; o record;
begin
  select * into e from events where id = p_event;
  if e.id is null or e.status <> 'active' then return; end if;
  select * into me from challenge_person(e, uid);
  req := challenge_required(e);
  who := coalesce((select name from profiles where id = uid), 'Someone');

  -- Personal milestones (by completed days) and finishing the challenge.
  foreach m in array e.milestones loop
    if m < req and me.done >= m and challenge_award(e, uid, 'day_' || m, 0) then
      perform challenge_announce(e, uid, 'reached day ' || m || ' of ' || e.title || '.', jsonb_build_object('type', 'milestone', 'milestone', m));
      perform notify(uid, 'challenge_milestone', null, jsonb_build_object('ref', e.id || ':' || m, 'event_id', e.id, 'milestone', m, 'title', e.title));
    end if;
  end loop;
  if me.done >= req and challenge_award(e, uid, 'complete', e.xp_reward) then
    insert into event_badges (user_id, event_id) values (uid, e.id) on conflict do nothing;
    perform challenge_announce(e, uid, 'completed ' || e.title || ': ' || me.done || ' completions.', jsonb_build_object('type', 'complete', 'done', me.done));
    perform notify(uid, 'challenge_complete', null, jsonb_build_object('ref', e.id, 'event_id', e.id, 'title', e.title));
    if (select count(*) from event_participants where event_id = e.id and left_at is null) <= 50 then
      for o in select user_id from event_participants where event_id = e.id and user_id <> uid and left_at is null and not removed loop
        perform notify(o.user_id, 'challenge_update', uid, jsonb_build_object('ref', e.id || ':done:' || uid, 'event_id', e.id, 'title', e.title, 'what', 'completed'));
      end loop;
    end if;
  end if;

  -- First place changes (by completions; ties keep the current leader).
  select b.user_id into leader from challenge_board(p_event, 'overall') b where b.done > 0 order by b.place, b.done desc limit 1;
  select l.user_id into prev from challenge_leaders l where l.event_id = e.id;
  if leader is not null and leader is distinct from prev and leader = uid
     and (prev is null or (select done from challenge_person(e, prev)) < me.done) then
    insert into challenge_leaders (event_id, user_id, since) values (e.id, uid, now()) on conflict (event_id) do update set user_id = uid, since = now();
    if prev is not null then
      perform challenge_announce(e, uid, 'moved into first place in ' || e.title || '.', jsonb_build_object('type', 'first_place'));
      perform notify(prev, 'challenge_overtaken', uid, jsonb_build_object('ref', e.id || ':' || utc_today(), 'event_id', e.id, 'title', e.title));
    end if;
  elsif prev is null and leader is not null then
    insert into challenge_leaders (event_id, user_id) values (e.id, leader) on conflict do nothing;
  end if;

  -- Shared streaks: whole challenge, and the person's team in team challenges.
  for tm in select null::uuid union all select team_id from event_participants where event_id = e.id and user_id = uid and team_id is not null loop
    tk := coalesce(tm::text, '');
    select * into g from challenge_group(e.id, tm);
    if g.current is null then continue; end if;
    foreach m in array e.milestones loop
      if g.current >= m and not exists (select 1 from challenge_group_marks where event_id = e.id and team_key = tk and milestone = m) then
        insert into challenge_group_marks (event_id, team_key, milestone) values (e.id, tk, m);
        perform challenge_announce(e, uid, 'completed the day that took ' || case when tm is null then 'the group' else coalesce((select name from challenge_teams where id = tm), 'their team') end
          || ' to a ' || m || '-day shared streak in ' || e.title || '.', jsonb_build_object('type', 'group_streak', 'milestone', m, 'team_id', tm));
        for o in select user_id from event_participants where event_id = e.id and left_at is null and not removed and (tm is null or team_id = tm) limit 200 loop
          perform notify(o.user_id, 'challenge_streak', null, jsonb_build_object('ref', e.id || ':' || tk || ':' || m, 'event_id', e.id, 'title', e.title, 'milestone', m));
        end loop;
      end if;
    end loop;
    -- One completion away: nudge the people still pending today (once a day, never a guilt message).
    if g.needed_now - g.done_now = 1 then
      for o in select p.user_id from event_participants p where p.event_id = e.id and p.left_at is null and not p.removed and (tm is null or p.team_id = tm)
               and not challenge_did(e, p.user_id, utc_today()) limit 200 loop
        perform notify(o.user_id, 'challenge_nudge', null, jsonb_build_object('ref', e.id || ':' || tk || ':' || utc_today(), 'event_id', e.id, 'title', e.title, 'streak', g.current));
      end loop;
    end if;
  end loop;
end $$;

-- =================================================================================================
-- Creating, editing, joining, teams
-- =================================================================================================
create or replace function public.challenge_create(p jsonb) returns text language plpgsql security definer set search_path = public as $$
declare cid text; s date := coalesce((p ->> 'starts')::date, utc_today()); en date := coalesce((p ->> 'ends')::date, coalesce((p ->> 'starts')::date, utc_today()) + 29);
  v_title text := trim(coalesce(p ->> 'title', '')); v_kind text := coalesce(p ->> 'mode', 'solo'); v_track text := coalesce(nullif(p ->> 'track', ''), 'checkin');
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if is_restricted(auth.uid()) then raise exception 'Your account is restricted right now.'; end if;
  perform guard_public_post(v_title || ' ' || coalesce(p ->> 'description', '') || ' ' || coalesce(p ->> 'rules', ''));
  if v_track = 'xp' then raise exception 'Choose how people record progress.'; end if;
  if (select count(*) from events where created_by = auth.uid() and created_at > now() - interval '1 day') >= 5 then raise exception 'You can create up to 5 challenges a day.'; end if;
  if (select count(*) from events where created_by = auth.uid() and status = 'active' and ends >= utc_today()) >= 30 then raise exception 'You have 30 active challenges — let some finish first.'; end if;
  if s < utc_today() - 1 then raise exception 'Start today or later.'; end if;
  if exists (select 1 from events where created_by = auth.uid() and status = 'active' and lower(events.title) = lower(v_title) and events.ends >= s) then
    raise exception 'You already run a challenge with this name.'; end if;
  cid := 'c-' || substr(md5(gen_random_uuid()::text), 1, 10);
  insert into events (id, title, description, rules, starts, ends, kind, sources, reward, required_days, badge, category, created_by, visibility, track, frequency, per_week,
    rest_days, min_minutes, requires_proof, proof_rule, max_participants, streak_rule, streak_percent, streak_target, xp_reward, milestones, template)
  values (cid, v_title, trim(coalesce(p ->> 'description', '')),
    coalesce(array(select left(trim(x), 160) from jsonb_array_elements_text(coalesce(p -> 'rules', '[]'::jsonb)) x where trim(x) <> '' limit 10), '{}'),
    s, en, case when v_kind = 'team' then 'team' else 'solo' end, '{}', left(coalesce(p ->> 'reward', ''), 80),
    greatest(0, coalesce((p ->> 'required_days')::int, 0)), 'community', coalesce(nullif(p ->> 'category', ''), 'discipline'), auth.uid(),
    coalesce(p ->> 'visibility', 'public'), v_track, coalesce(p ->> 'frequency', 'daily'), coalesce((p ->> 'per_week')::int, 1),
    coalesce(array(select (x)::int from jsonb_array_elements_text(coalesce(p -> 'rest_days', '[]'::jsonb)) x), '{}'),
    coalesce((p ->> 'min_minutes')::int, 0), coalesce((p ->> 'requires_proof')::boolean, false) or v_track = 'proof', left(coalesce(p ->> 'proof_rule', ''), 300),
    nullif((p ->> 'max_participants')::int, 0), coalesce(p ->> 'streak_rule', 'percent'), coalesce((p ->> 'streak_percent')::int, 80), coalesce((p ->> 'streak_target')::int, 1),
    least(300, greatest(0, coalesce((p ->> 'xp_reward')::int, 100))),
    coalesce(array(select (x)::int from jsonb_array_elements_text(coalesce(p -> 'milestones', '[7,14,21,30,60,90]'::jsonb)) x where (x)::int between 1 and 365), '{7,14,21,30}'),
    p ->> 'template');
  insert into event_participants (event_id, user_id) values (cid, auth.uid());
  return cid;
end $$;

create or replace function public.challenge_update(p_event text, p jsonb) returns void language plpgsql security definer set search_path = public as $$
declare e events;
begin
  select * into e from events where id = p_event;
  if e.created_by is distinct from auth.uid() then raise exception 'Only the creator can edit this challenge.'; end if;
  perform guard_public_post(coalesce(p ->> 'title', '') || ' ' || coalesce(p ->> 'description', ''));
  update events set
    title = coalesce(nullif(trim(p ->> 'title'), ''), title),
    description = coalesce(p ->> 'description', description),
    rules = coalesce(array(select left(trim(x), 160) from jsonb_array_elements_text(p -> 'rules') x where trim(x) <> '' limit 10), rules),
    visibility = coalesce(p ->> 'visibility', visibility),
    proof_rule = coalesce(left(p ->> 'proof_rule', 300), proof_rule),
    max_participants = case when p ? 'max_participants' then nullif((p ->> 'max_participants')::int, 0) else max_participants end,
    -- Dates and scoring rules only change before the challenge starts (fair to people who joined).
    starts = case when e.starts > utc_today() and p ? 'starts' then (p ->> 'starts')::date else starts end,
    ends = case when e.starts > utc_today() and p ? 'ends' then (p ->> 'ends')::date else ends end,
    required_days = case when e.starts > utc_today() and p ? 'required_days' then (p ->> 'required_days')::int else required_days end,
    xp_reward = case when e.starts > utc_today() and p ? 'xp_reward' then least(300, (p ->> 'xp_reward')::int) else xp_reward end
  where id = p_event;
end $$;

create or replace function public.challenge_cancel(p_event text, p_reason text default '') returns void language plpgsql security definer set search_path = public as $$
declare e events; o record;
begin
  select * into e from events where id = p_event;
  if e.created_by is distinct from auth.uid() and not is_mod(auth.uid()) then raise exception 'Only the creator can cancel this challenge.'; end if;
  update events set status = 'cancelled' where id = p_event;
  for o in select user_id from event_participants where event_id = p_event and user_id <> auth.uid() and left_at is null limit 1000 loop
    perform notify(o.user_id, 'challenge_cancelled', null, jsonb_build_object('ref', p_event, 'event_id', p_event, 'title', e.title, 'note', left(p_reason, 200)));
  end loop;
end $$;

-- Join (public, invited, or official), or leave (history and awards are kept).
create or replace function public.event_join(p_event text, p_join boolean) returns void language plpgsql security definer set search_path = public as $$
declare e events; n int;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into e from events where id = p_event;
  if e.id is null or not can_see_challenge(p_event) then raise exception 'Challenge not found.'; end if;
  if not p_join then
    update event_participants set left_at = now(), team_id = null where event_id = p_event and user_id = auth.uid() and left_at is null;
    return;
  end if;
  if is_restricted(auth.uid(), array['suspend']) then raise exception 'Your account is restricted right now.'; end if;
  if e.status <> 'active' or e.hidden then raise exception 'This challenge isn’t running.'; end if;
  if e.ends < utc_today() then raise exception 'This challenge has ended.'; end if;
  if exists (select 1 from event_participants where event_id = p_event and user_id = auth.uid() and removed) then raise exception 'You can’t rejoin this challenge.'; end if;
  if e.visibility <> 'public' and e.created_by is distinct from auth.uid() and not exists (select 1 from challenge_invites where event_id = p_event and user_id = auth.uid()) then
    raise exception 'This challenge is invitation-only.'; end if;
  n := (select count(*) from event_participants where event_id = p_event and left_at is null);
  if e.max_participants is not null and n >= e.max_participants then raise exception 'This challenge is full.'; end if;
  insert into event_participants (event_id, user_id) values (p_event, auth.uid())
    on conflict (event_id, user_id) do update set left_at = null;
  if e.created_by is not null and e.created_by <> auth.uid() then
    perform notify(e.created_by, 'challenge_joined', auth.uid(), jsonb_build_object('ref', p_event || ':' || utc_today(), 'event_id', p_event, 'title', e.title));
  end if;
end $$;

create or replace function public.event_invite(p_event text, target uuid) returns void language plpgsql security definer set search_path = public as $$
declare e events;
begin
  select * into e from events where id = p_event;
  if e.id is null or e.ends < utc_today() or e.status <> 'active' then raise exception 'not found'; end if;
  if not is_friend(auth.uid(), target) then raise exception 'You can invite friends.'; end if;
  if not (challenge_member(p_event, auth.uid()) or e.created_by = auth.uid()) then raise exception 'Join the challenge first.'; end if;
  if (select count(*) from challenge_invites where invited_by = auth.uid() and created_at > now() - interval '1 day') >= 50 then raise exception 'too many invites today'; end if;
  insert into challenge_invites (event_id, user_id, invited_by) values (p_event, target, auth.uid()) on conflict do nothing;
  perform notify(target, 'challenge_invite', auth.uid(), jsonb_build_object('ref', p_event, 'event_id', p_event, 'title', e.title));
end $$;

create or replace function public.challenge_team_create(p_event text, p_name text) returns uuid language plpgsql security definer set search_path = public as $$
declare e events; tid uuid;
begin
  select * into e from events where id = p_event;
  if e.kind <> 'team' then raise exception 'This isn’t a team challenge.'; end if;
  if not challenge_member(p_event, auth.uid()) then raise exception 'Join the challenge first.'; end if;
  if (select count(*) from challenge_teams where event_id = p_event) >= 100 then raise exception 'This challenge has enough teams.'; end if;
  perform guard_public_post(p_name);
  insert into challenge_teams (event_id, name, created_by) values (p_event, trim(p_name), auth.uid()) returning id into tid;
  update event_participants set team_id = tid where event_id = p_event and user_id = auth.uid();
  return tid;
end $$;

create or replace function public.challenge_team_join(p_event text, p_team uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not challenge_member(p_event, auth.uid()) then raise exception 'Join the challenge first.'; end if;
  if not exists (select 1 from challenge_teams where id = p_team and event_id = p_event) then raise exception 'Team not found.'; end if;
  update event_participants set team_id = p_team where event_id = p_event and user_id = auth.uid();
end $$;

create or replace function public.challenge_remove(p_event text, p_user uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if (select created_by from events where id = p_event) is distinct from auth.uid() and not is_mod(auth.uid()) then raise exception 'Only the creator can remove people.'; end if;
  if p_user = auth.uid() then raise exception 'Use leave instead.'; end if;
  update event_participants set removed = true, left_at = coalesce(left_at, now()), team_id = null where event_id = p_event and user_id = p_user;
end $$;

-- =================================================================================================
-- Recording completions and reviewing proof
-- =================================================================================================
-- p_day is the person's local date (time zones), accepted within a day of UTC today.
create or replace function public.challenge_checkin(p_event text, p_day date, p_minutes int default 0, p_note text default '', p_proof text default null)
returns text language plpgsql security definer set search_path = public as $$
declare e events; st text := 'valid'; ver boolean := false;
begin
  select * into e from events where id = p_event;
  if e.id is null or not challenge_member(p_event, auth.uid()) then raise exception 'Join the challenge first.'; end if;
  if e.track = 'xp' then raise exception 'This challenge counts your missions automatically.'; end if;
  if e.status <> 'active' or e.hidden then raise exception 'This challenge isn’t running.'; end if;
  if p_day < utc_today() - 1 or p_day > utc_today() + 1 then raise exception 'You can record today only.'; end if;
  if not challenge_scheduled(e, p_day) then raise exception 'Today is a rest day or outside the challenge dates.'; end if;
  if exists (select 1 from challenge_checkins where event_id = p_event and user_id = auth.uid() and day = p_day) then raise exception 'Already recorded for today.'; end if;
  if (select count(*) from challenge_checkins where user_id = auth.uid() and created_at > now() - interval '1 minute') >= 20 then raise exception 'Slow down a little.'; end if;
  if e.track = 'timed' and coalesce(p_minutes, 0) < greatest(e.min_minutes, 1) then raise exception 'Record at least % minutes.', greatest(e.min_minutes, 1); end if;
  if e.track = 'reflection' and length(trim(coalesce(p_note, ''))) < 20 then raise exception 'Write a short reflection (20+ characters).'; end if;
  if p_proof is not null and p_proof !~ ('^' || auth.uid()::text || '/[0-9a-f-]{36}\.(jpg|png|webp|mp4|mov)$') then raise exception 'bad proof file'; end if;
  if e.requires_proof then
    if p_proof is null then raise exception 'This challenge needs a photo or video as proof.'; end if;
    st := 'pending'; -- counts once the creator approves it
  end if;
  -- Verified = backed by the app's own server-checked activity that day.
  if e.track in ('habit', 'workout') then
    ver := exists (select 1 from xp_events x where x.user_id = auth.uid() and x.day between p_day - 1 and p_day + 1
      and x.source = any(case when e.track = 'workout' then array['workout'] else array['habit', 'routine'] end));
  end if;
  insert into challenge_checkins (event_id, user_id, day, minutes, note, proof_path, status, verified)
    values (p_event, auth.uid(), p_day, greatest(0, coalesce(p_minutes, 0)), left(coalesce(p_note, ''), 500), p_proof, st, ver);
  if st = 'valid' then perform challenge_after(p_event, auth.uid());
  elsif e.created_by is not null then
    perform notify(e.created_by, 'challenge_review', auth.uid(), jsonb_build_object('ref', p_event || ':' || auth.uid() || ':' || p_day, 'event_id', p_event, 'title', e.title));
  end if;
  return st;
end $$;

create or replace function public.challenge_review(p_event text, p_user uuid, p_day date, p_approve boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if (select created_by from events where id = p_event) is distinct from auth.uid() and not is_mod(auth.uid()) then raise exception 'Only the creator can review proof.'; end if;
  if p_user = auth.uid() and not is_mod(auth.uid()) then raise exception 'Someone else needs to review your own proof.'; end if;
  update challenge_checkins set status = case when p_approve then 'approved' else 'rejected' end, reviewed_by = auth.uid()
    where event_id = p_event and user_id = p_user and day = p_day and status = 'pending';
  if not found then raise exception 'Nothing to review.'; end if;
  if p_approve then perform challenge_after(p_event, p_user); end if;
end $$;

create or replace function public.challenge_review_queue(p_event text) returns table (user_id uuid, name text, day date, note text, proof_path text, minutes int, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.user_id, p.name, c.day, c.note, c.proof_path, c.minutes, c.created_at from challenge_checkins c join profiles p on p.id = c.user_id
  where c.event_id = p_event and c.status = 'pending'
    and ((select created_by from events where id = p_event) = auth.uid() or is_mod(auth.uid()))
  order by c.created_at
$$;

-- Proof files: visible to their owner, the challenge creator and moderators only.
create or replace function public.can_view_proof(p_name text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from challenge_checkins c join events e on e.id = c.event_id
    where c.proof_path = p_name and (e.created_by = auth.uid() or is_mod(auth.uid())))
$$;
revoke all on function public.can_view_proof(text) from public, anon;
grant execute on function public.can_view_proof(text) to authenticated;
do $$ begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'objects') then
    execute $p$create policy "challenge proof: creator reviews" on storage.objects for select to authenticated using (
      bucket_id = 'post-media' and public.can_view_proof(name))$p$;
  end if;
end $$;

-- Reports about a challenge or a suspicious completion.
alter table public.reports add column if not exists event_id text references public.events on delete set null;
create or replace function public.report_challenge(p_event text, p_user uuid, p_reason text, p_detail text default null) returns void language plpgsql security definer set search_path = public as $$
begin
  if not can_see_challenge(p_event) then raise exception 'not found'; end if;
  if (select count(*) from reports where reporter_id = auth.uid() and created_at > now() - interval '1 day') >= 30 then raise exception 'too many reports today'; end if;
  insert into reports (reporter_id, reported_user, event_id, reason, content)
    values (auth.uid(), coalesce(p_user, (select created_by from events where id = p_event)), p_event, p_reason, left(p_detail, 4000));
end $$;

create or replace function public.mod_hide_challenge(p_event text, p_hidden boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_mod(auth.uid()) then raise exception 'moderators only'; end if;
  update events set hidden = p_hidden where id = p_event;
  update reports set status = 'actioned', handled_by = auth.uid(), handled_at = now(), resolution = case when p_hidden then 'Challenge removed' else 'Challenge restored' end
    where event_id = p_event and status = 'open';
end $$;

drop function if exists public.mod_queue(text);
create or replace function public.mod_queue(p_status text default 'open') returns table (id bigint, created_at timestamptz, reporter_id uuid, reporter_name text, reported_user uuid, reported_name text,
  kind text, ref bigint, reason text, content text, public_body text, status text, resolution text, reports_on_user int, server_id text, event_id text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_mod(auth.uid()) then raise exception 'moderators only'; end if;
  return query
    select r.id, r.created_at, r.reporter_id, rp.name, r.reported_user, up.name,
      case when r.event_id is not null then 'challenge' when r.server_id is not null then 'server' when r.message_id is not null then 'room_message' when r.activity_id is not null then 'activity'
        when r.comment_id is not null then 'comment' when r.dm_message_id is not null then 'dm' else 'user' end,
      coalesce(r.message_id, r.activity_id, r.comment_id, r.dm_message_id), r.reason, r.content,
      coalesce((select m.body from community_messages m where m.id = r.message_id), (select a.body from activity a where a.id = r.activity_id), (select c.body from activity_comments c where c.id = r.comment_id),
        (select s.name || ' — ' || s.description from servers s where s.id = r.server_id), (select ev.title || ' — ' || ev.description from events ev where ev.id = r.event_id)),
      r.status, r.resolution, (select count(*)::int from reports x where x.reported_user = r.reported_user and x.created_at > now() - interval '30 days'), r.server_id, r.event_id
    from reports r left join profiles rp on rp.id = r.reporter_id left join profiles up on up.id = r.reported_user
    where r.status = p_status order by r.created_at limit 200;
end $$;

-- =================================================================================================
-- Reading: discover, details, my history, creator dashboard, challenge announcements
-- =================================================================================================
-- filter: all | trending | popular | beginner | team | friends | mine.  category: '' or a category.
create or replace function public.challenge_directory(p_query text default '', p_category text default '', p_filter text default 'all')
returns table (id text, title text, description text, category text, starts date, ends date, days int, kind text, visibility text, track text, requires_proof boolean,
  participants int, active_today int, active_3d int, xp_reward int, reward text, creator_id uuid, creator_name text, official boolean, joined boolean, friends_in int, status text)
language sql stable security definer set search_path = public as $$
  with base as (
    select e.*, (select count(*)::int from event_participants p where p.event_id = e.id and p.left_at is null and not p.removed) as n,
      (select count(distinct c.user_id)::int from challenge_checkins c where c.event_id = e.id and c.day = utc_today() and c.status in ('valid', 'approved', 'pending')) as today_n,
      (select count(*)::int from challenge_checkins c where c.event_id = e.id and c.day > utc_today() - 3) as recent_n,
      exists (select 1 from event_participants p where p.event_id = e.id and p.user_id = auth.uid() and p.left_at is null and not p.removed) as me_in,
      (select count(*)::int from event_participants p where p.event_id = e.id and p.left_at is null and is_friend(auth.uid(), p.user_id)) as fr
    from events e
    where can_see_challenge(e.id) and not e.hidden
      and (p_filter = 'mine' or (e.status = 'active' and e.ends >= utc_today() and (e.visibility = 'public' or e.created_by = auth.uid()
           or exists (select 1 from challenge_invites i where i.event_id = e.id and i.user_id = auth.uid()))))
      and (coalesce(p_category, '') = '' or e.category = p_category)
      and (coalesce(trim(p_query), '') = '' or e.title ilike '%' || trim(p_query) || '%' or e.description ilike '%' || trim(p_query) || '%')
  )
  select b.id, b.title, b.description, b.category, b.starts, b.ends, (b.ends - b.starts + 1)::int, b.kind, b.visibility, b.track, b.requires_proof,
    b.n, b.today_n, b.recent_n, b.xp_reward, b.reward, b.created_by, (select name from profiles where profiles.id = b.created_by), b.created_by is null, b.me_in, b.fr, b.status
  from base b
  where case p_filter
    when 'mine' then b.me_in or b.created_by = auth.uid()
    when 'beginner' then b.ends - b.starts + 1 <= 14 or b.category = 'beginner'
    when 'team' then b.kind in ('team', 'guild')
    when 'friends' then b.fr > 0 or is_friend(auth.uid(), b.created_by)
    when 'popular' then b.ends - b.starts + 1 between 28 and 31
    else true end
  order by case when p_filter = 'trending' then b.recent_n end desc nulls last,
    case when p_filter = 'popular' then b.n end desc nulls last,
    b.me_in desc, b.n desc, b.starts
  limit 100
$$;

create or replace function public.challenge_info(p_event text)
returns table (id text, title text, description text, rules text[], category text, starts date, ends date, kind text, visibility text, track text, frequency text, per_week int,
  rest_days int[], min_minutes int, requires_proof boolean, proof_rule text, max_participants int, streak_rule text, streak_percent int, streak_target int, xp_reward int,
  milestones int[], reward text, status text, creator_id uuid, creator_name text, official boolean, participants int, required int,
  joined boolean, left_before boolean, invited boolean, my_team uuid, can_manage boolean, today date)
language sql stable security definer set search_path = public as $$
  select e.id, e.title, e.description, e.rules, e.category, e.starts, e.ends, e.kind, e.visibility, e.track, e.frequency, e.per_week, e.rest_days, e.min_minutes,
    e.requires_proof, e.proof_rule, e.max_participants, e.streak_rule, e.streak_percent, e.streak_target, e.xp_reward, e.milestones, e.reward, e.status,
    e.created_by, (select name from profiles where profiles.id = e.created_by), e.created_by is null,
    (select count(*)::int from event_participants p where p.event_id = e.id and p.left_at is null and not p.removed), challenge_required(e),
    challenge_member(e.id, auth.uid()),
    exists (select 1 from event_participants p where p.event_id = e.id and p.user_id = auth.uid() and p.left_at is not null),
    exists (select 1 from challenge_invites i where i.event_id = e.id and i.user_id = auth.uid()),
    (select p.team_id from event_participants p where p.event_id = e.id and p.user_id = auth.uid()),
    e.created_by = auth.uid() or is_mod(auth.uid()), utc_today()
  from events e where e.id = p_event and can_see_challenge(p_event)
$$;

create or replace function public.challenge_me(p_event text) returns table (done int, pending int, streak int, best int, today_done boolean, today_status text, verified int, awards text[])
language sql stable security definer set search_path = public as $$
  select x.done, x.pending, x.streak, x.best, x.today_done,
    (select c.status from challenge_checkins c where c.event_id = e.id and c.user_id = auth.uid() and c.day between utc_today() - 1 and utc_today() + 1 order by c.day desc limit 1),
    x.verified, coalesce((select array_agg(a.kind order by a.awarded_at) from challenge_awards a where a.event_id = e.id and a.user_id = auth.uid()), '{}')
  from events e cross join lateral challenge_person(e.*, auth.uid()) x where e.id = p_event and can_see_challenge(p_event)
$$;

create or replace function public.my_challenges() returns table (id text, title text, category text, starts date, ends date, kind text, state text, done int, required int,
  streak int, best int, awards int, xp int, official boolean, mine boolean)
language sql stable security definer set search_path = public as $$
  select e.id, e.title, e.category, e.starts, e.ends, e.kind,
    case when e.status = 'cancelled' then 'cancelled' when p.left_at is not null then 'left' when x.done >= challenge_required(e) then 'completed'
      when e.ends < utc_today() then 'ended' when e.starts > utc_today() then 'upcoming' else 'active' end,
    x.done, challenge_required(e), x.streak, x.best,
    (select count(*)::int from challenge_awards a where a.event_id = e.id and a.user_id = auth.uid()),
    (select coalesce(sum(a.xp), 0)::int from challenge_awards a where a.event_id = e.id and a.user_id = auth.uid()),
    e.created_by is null, e.created_by = auth.uid()
  from event_participants p join events e on e.id = p.event_id cross join lateral challenge_person(e.*, auth.uid()) x
  where p.user_id = auth.uid() and not p.removed
  order by (e.ends >= utc_today() and p.left_at is null) desc, e.ends desc
$$;

create or replace function public.challenge_dashboard(p_event text) returns table (participants int, joined_today int, done_today int, pending_today int, proofs_waiting int,
  pending_people jsonb)
language sql stable security definer set search_path = public as $$
  select (select count(*)::int from event_participants p where p.event_id = e.id and p.left_at is null and not p.removed),
    (select count(*)::int from event_participants p where p.event_id = e.id and p.joined_at::date = utc_today()),
    (select count(*)::int from event_participants p where p.event_id = e.id and p.left_at is null and not p.removed and challenge_did(e, p.user_id, utc_today())),
    (select count(*)::int from event_participants p where p.event_id = e.id and p.left_at is null and not p.removed and not challenge_did(e, p.user_id, utc_today())),
    (select count(*)::int from challenge_checkins c where c.event_id = e.id and c.status = 'pending'),
    coalesce((select jsonb_agg(jsonb_build_object('user_id', p.user_id, 'name', pr.name)) from event_participants p join profiles pr on pr.id = p.user_id
      where p.event_id = e.id and p.left_at is null and not p.removed and not challenge_did(e, p.user_id, utc_today())), '[]'::jsonb)
  from events e where e.id = p_event and (e.created_by = auth.uid() or is_mod(auth.uid()))
$$;

-- Announcements for one challenge (respects the feed's visibility rules).
create or replace function public.challenge_feed(p_event text, p_limit int default 20) returns setof bigint language sql stable security definer set search_path = public as $$
  select a.id from activity a where a.kind = 'challenge' and a.data ->> 'event_id' = p_event and can_see_activity(a.id) order by a.created_at desc limit least(p_limit, 50)
$$;

-- Lock-screen text, now including the challenge kinds.
create or replace function public.push_text(n notifications) returns text[] language sql stable security definer set search_path = public as $$
  select array[
    case n.kind
      when 'friend_request' then 'New friend request' when 'friend_accept' then 'Friend request accepted' when 'guild_invite' then 'Guild invitation'
      when 'guild_request' then 'Guild join request' when 'comment' then 'New comment' when 'reply' then 'New reply' when 'reaction' then 'New reaction'
      when 'mention' then 'You were mentioned' when 'group_added' then 'Added to a group' when 'challenge_invite' then 'Challenge invitation'
      when 'challenge_complete' then 'Challenge complete' when 'moderation' then 'Account notice' when 'appeal' then 'Appeal update' when 'follow' then 'New follower'
      when 'server_request' then 'Server join request' when 'server_accept' then 'Welcome to the server' when 'rank_up' then 'You moved up' when 'rank_passed' then 'Someone passed you'
      when 'challenge_milestone' then 'Challenge milestone' when 'challenge_overtaken' then 'New leader' when 'challenge_streak' then 'Shared streak milestone'
      when 'challenge_nudge' then 'One more completion' when 'challenge_joined' then 'New participant' when 'challenge_update' then 'Challenge update'
      when 'challenge_cancelled' then 'Challenge cancelled' when 'challenge_review' then 'Proof to review'
      else 'ASCEND' end,
    case when n.kind in ('moderation', 'appeal') then 'Open ASCEND for details.'
      when n.kind = 'rank_up' then 'You are now #' || coalesce(n.data ->> 'place', '?') || case when n.data ->> 'scope' = 'friends' then ' among friends this week.' else ' this week.' end
      when n.kind = 'challenge_milestone' then 'Day ' || coalesce(n.data ->> 'milestone', '') || ' of ' || coalesce(n.data ->> 'title', 'your challenge') || '. Keep it going.'
      when n.kind = 'challenge_complete' then 'You completed ' || coalesce(n.data ->> 'title', 'your challenge') || '. Your badge is unlocked.'
      when n.kind = 'challenge_streak' then coalesce(n.data ->> 'title', 'Your challenge') || ' reached a ' || coalesce(n.data ->> 'milestone', '') || '-day shared streak.'
      when n.kind = 'challenge_nudge' then 'Your group is one completion away today in ' || coalesce(n.data ->> 'title', 'your challenge') || '.'
      when n.kind = 'challenge_cancelled' then coalesce(n.data ->> 'title', 'A challenge') || ' was cancelled by its creator.'
      else coalesce((select name from profiles where id = n.actor_id), 'Someone') || case n.kind
        when 'friend_request' then ' wants to be friends.' when 'friend_accept' then ' accepted your request.' when 'guild_invite' then ' invited you to a guild.'
        when 'guild_request' then ' asked to join your guild.' when 'comment' then ' commented on your post.' when 'reply' then ' replied to you.'
        when 'reaction' then ' reacted to your post.' when 'mention' then ' mentioned you.' when 'group_added' then ' added you to a group chat.'
        when 'challenge_invite' then ' invited you to ' || coalesce(n.data ->> 'title', 'a challenge') || '.' when 'follow' then ' followed you.'
        when 'server_request' then ' asked to join your server.' when 'server_accept' then ' let you in.' when 'rank_passed' then ' passed you on the weekly friends board.'
        when 'challenge_overtaken' then ' moved into first place in ' || coalesce(n.data ->> 'title', 'your challenge') || '.'
        when 'challenge_joined' then ' joined ' || coalesce(n.data ->> 'title', 'your challenge') || '.'
        when 'challenge_update' then ' completed ' || coalesce(n.data ->> 'title', 'the challenge') || '.'
        when 'challenge_review' then ' submitted proof in ' || coalesce(n.data ->> 'title', 'your challenge') || '.'
        else '' end end]
$$;
revoke all on function public.push_text(notifications) from public, anon, authenticated;

-- =================================================================================================
-- Realtime & grants
-- =================================================================================================
do $$ begin
  begin alter publication supabase_realtime add table public.challenge_checkins; exception when others then null; end;
  begin alter publication supabase_realtime add table public.event_participants; exception when others then null; end;
end $$;

do $$ declare f text; begin
  foreach f in array array['challenge_create(jsonb)', 'challenge_update(text,jsonb)', 'challenge_cancel(text,text)', 'event_join(text,boolean)', 'event_invite(text,uuid)',
    'challenge_team_create(text,text)', 'challenge_team_join(text,uuid)', 'challenge_remove(text,uuid)', 'challenge_checkin(text,date,int,text,text)',
    'challenge_review(text,uuid,date,boolean)', 'challenge_review_queue(text)', 'report_challenge(text,uuid,text,text)', 'mod_hide_challenge(text,boolean)', 'mod_queue(text)',
    'challenge_directory(text,text,text)', 'challenge_info(text)', 'challenge_me(text)', 'my_challenges()', 'challenge_dashboard(text)', 'challenge_feed(text,int)',
    'challenge_board(text,text)', 'challenge_team_board(text)', 'challenge_group(text,uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['utc_today()', 'challenge_member(text,uuid)', 'can_see_challenge(text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['challenge_announce(events,uuid,text,jsonb)', 'challenge_award(events,uuid,text,int)', 'challenge_after(text,uuid)', 'challenge_person(events,uuid)',
    'challenge_did(events,uuid,date)', 'challenge_met(events,uuid,date,date)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;
