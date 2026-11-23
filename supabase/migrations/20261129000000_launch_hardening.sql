-- Launch hardening: server-side spam checks, quiet hours for pushes, automatic temporary mute after
-- several independent reports, and server defaults for notification kinds that match the app.

-- =================================================================================================
-- Access tightening found by the security audit (supabase/tests/security_audit.sql)
-- =================================================================================================
-- League placement was writable through the API (no row level security). Only server functions
-- (security definer) read or write it now.
alter table public.season_leagues enable row level security;
revoke all on public.season_leagues from anon, authenticated;

-- Signed-out visitors never write anything. Row level security already blocked these writes; this
-- removes the grants as well, for the app's own tables (anything else in the schema is left alone).
do $$
declare t text;
begin
  foreach t in array array['activity', 'activity_comments', 'activity_reactions', 'appeals', 'arcs', 'backup_keys', 'blocks', 'challenge_awards',
    'challenge_checkins', 'challenge_group_marks', 'challenge_invites', 'challenge_leaders', 'challenge_teams', 'check_ins', 'community_messages',
    'community_reactions', 'conversation_members', 'conversations', 'device_keys', 'direct_messages', 'dm_reactions', 'event_badges',
    'event_participants', 'events', 'follows', 'friendships', 'goals', 'guild_goals', 'guild_invites', 'guild_members', 'guild_requests', 'guilds',
    'habit_logs', 'habits', 'milestones', 'notifications', 'profiles', 'push_tokens', 'push_queue', 'reflections', 'reports', 'restrictions',
    'season_leagues', 'server_bans', 'server_channels', 'server_members', 'server_requests', 'servers', 'tasks', 'user_snapshots', 'xp_events'] loop
    if to_regclass('public.' || t) is not null then
      execute format('revoke insert, update, delete, truncate on public.%I from anon', t);
    end if;
  end loop;
end $$;

-- =================================================================================================
-- Spam checks on all public text (room messages, posts, comments, challenges, server text)
-- =================================================================================================
-- Same signature as before, so every existing trigger and function picks the new rules up.
create or replace function public.guard_public_post(body text, kinds text[] default array['mute', 'suspend']) returns void language plpgsql stable security definer set search_path = public as $$
declare
  b text := coalesce(body, '');
  links int;
  age interval;
begin
  if auth.uid() is null then return; end if; -- service role / definer inserts
  if is_restricted(auth.uid(), kinds) then raise exception 'Your account is restricted from posting right now. See Settings → Safety for details and appeals.'; end if;
  age := account_age(auth.uid());
  links := (select count(*) from regexp_matches(b, '(https?://|www\.)', 'gi'));
  if links > 0 and age < interval '24 hours' then raise exception 'New accounts can post links after their first day.'; end if;
  if links > 3 then raise exception 'Please keep it to 3 links or fewer.'; end if;
  -- Invite links to outside chats are the most common way spam moves people off-platform.
  if b ~* '(t\.me/|telegram\.me/|wa\.me/|chat\.whatsapp\.com|discord\.gg/|discord\.com/invite)' and age < interval '7 days' then
    raise exception 'Invite links to other chat apps can be shared after your first week.';
  end if;
  if b ~* '(free\s+(followers|crypto|bitcoin|robux|gift\s*card)|crypto\s+giveaway|double\s+your\s+(money|crypto|bitcoin)|guaranteed\s+(profit|returns)|investment\s+opportunity|earn\s+\$?\d+[k]?\s*(a|per)\s*(day|week|hour)|onlyfans\.com|cash\s*app\s*\$)' then
    raise exception 'This looks like spam, so it wasn’t posted. If that’s wrong, rephrase it or contact support.';
  end if;
  if (select count(*) from regexp_matches(b, '(^|\s)@[A-Za-z0-9_]{2,}', 'g')) > 8 then raise exception 'Please mention at most 8 people at once.'; end if;
  if b ~ '(.)\1{29,}' then raise exception 'That message has too many repeated characters.'; end if;
end $$;

-- The same text posted again and again across rooms, posts and comments is flooding, even when slow.
create or replace function public.guard_repeat(p_body text) returns void language plpgsql stable security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null or length(coalesce(p_body, '')) < 12 then return; end if;
  n := (select count(*) from community_messages where user_id = auth.uid() and body = p_body and created_at > now() - interval '10 minutes')
     + (select count(*) from activity where user_id = auth.uid() and body = p_body and created_at > now() - interval '10 minutes')
     + (select count(*) from activity_comments where user_id = auth.uid() and body = p_body and created_at > now() - interval '10 minutes');
  if n >= 3 then raise exception 'You’ve posted that a few times already. Try again later.'; end if;
end $$;
revoke all on function public.guard_repeat(text) from public, anon, authenticated;

create or replace function public.trg_repeat_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform guard_repeat(new.body);
  return new;
end $$;
-- Feed posts: only ones people write. Automatic posts (milestones, level-ups) never count as flooding.
create or replace function public.trg_post_repeat_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'post' then perform guard_repeat(new.body); end if;
  return new;
end $$;
drop trigger if exists repeat_guard on public.community_messages;
create trigger repeat_guard before insert on public.community_messages for each row execute function public.trg_repeat_guard();
drop trigger if exists repeat_guard on public.activity_comments;
create trigger repeat_guard before insert on public.activity_comments for each row execute function public.trg_repeat_guard();
drop trigger if exists repeat_guard on public.activity;
create trigger repeat_guard before insert on public.activity for each row execute function public.trg_post_repeat_guard();

-- =================================================================================================
-- Automatic temporary mute: 5 different people (with accounts older than 3 days) reporting someone's
-- public content within 24 hours mutes them for 24 hours until a moderator looks. Reversible: the
-- moderator lifts it, and the person can appeal like any other restriction.
-- =================================================================================================
create or replace function public.trg_report_automute() returns trigger language plpgsql security definer set search_path = public as $$
declare n int; rid bigint;
begin
  if new.reported_user is null or new.dm_message_id is not null then return new; end if; -- private chats never auto-mute
  if is_mod(new.reported_user) or is_restricted(new.reported_user, array['mute', 'suspend']) then return new; end if;
  select count(distinct r.reporter_id) into n from reports r join profiles p on p.id = r.reporter_id
    where r.reported_user = new.reported_user and r.status = 'open' and r.created_at > now() - interval '24 hours'
      and (r.message_id is not null or r.activity_id is not null or r.comment_id is not null or r.event_id is not null)
      and p.created_at < now() - interval '3 days';
  if n >= 5 then
    insert into restrictions (user_id, kind, reason, until, created_by)
      values (new.reported_user, 'mute', 'Automatic: several people reported your posts. A moderator will review it.', now() + interval '24 hours', null)
      returning id into rid;
    perform notify(new.reported_user, 'moderation', null, jsonb_build_object('ref', 'auto:' || rid, 'action', 'mute', 'note', 'Several people reported your posts. Posting is paused for 24 hours while a moderator reviews it.', 'restriction_id', rid));
  end if;
  return new;
end $$;
drop trigger if exists report_automute on public.reports;
create trigger report_automute after insert on public.reports for each row execute function public.trg_report_automute();

-- =================================================================================================
-- Notification defaults on the server match the switches the app shows (off unless turned on).
-- =================================================================================================
create or replace function public.notify(p_user uuid, p_kind text, p_actor uuid, p_data jsonb default '{}'::jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare prefs jsonb;
  defaults jsonb := '{"reaction": false, "follow": false, "challenge_overtaken": false, "challenge_update": false, "challenge_joined": false}'::jsonb;
begin
  if p_user is null or p_user = p_actor then return; end if;
  if p_actor is not null and is_blocked(p_user, p_actor) then return; end if;
  select notify_prefs into prefs from profiles where id = p_user;
  if coalesce((coalesce(prefs, '{}'::jsonb) ->> p_kind), (defaults ->> p_kind), 'true') = 'false' then return; end if;
  if exists (select 1 from notifications n where n.user_id = p_user and n.kind = p_kind and n.actor_id is not distinct from p_actor
             and n.data ->> 'ref' is not distinct from p_data ->> 'ref' and n.created_at > now() - interval '10 minutes') then return; end if;
  if (select count(*) from notifications n where n.user_id = p_user and n.created_at > now() - interval '1 day') >= 200 then return; end if;
  insert into notifications (user_id, kind, actor_id, data) values (p_user, p_kind, p_actor, coalesce(p_data, '{}'::jsonb));
end $$;
revoke all on function public.notify(uuid, text, uuid, jsonb) from public, anon, authenticated;

-- =================================================================================================
-- Quiet hours for pushes. The app copies your quiet hours and time zone here; during them the server
-- sends no push at all (notifications still wait in the app). Moderation notices always go through.
-- =================================================================================================
alter table public.profiles
  add column if not exists quiet_start text check (quiet_start ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  add column if not exists quiet_end text check (quiet_end ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  add column if not exists time_zone text check (length(time_zone) <= 64);
grant update (quiet_start, quiet_end, time_zone) on public.profiles to authenticated;

create or replace function public.in_quiet_hours(uid uuid) returns boolean language plpgsql stable security definer set search_path = public as $$
declare p profiles; t text;
begin
  select * into p from profiles where id = uid;
  if p.quiet_start is null or p.quiet_end is null or p.quiet_start = p.quiet_end then return false; end if;
  begin
    t := to_char(now() at time zone coalesce(nullif(p.time_zone, ''), 'UTC'), 'HH24:MI');
  exception when others then
    t := to_char(now() at time zone 'UTC', 'HH24:MI'); -- unknown time zone name
  end;
  return case when p.quiet_start > p.quiet_end then t >= p.quiet_start or t < p.quiet_end else t >= p.quiet_start and t < p.quiet_end end;
end $$;
revoke all on function public.in_quiet_hours(uuid) from public, anon, authenticated;

create or replace function public.push_enqueue(p_user uuid, p_title text, p_body text, p_data jsonb, p_collapse text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce((select push_enabled from profiles where id = p_user), false) then return; end if;
  if not exists (select 1 from push_tokens where user_id = p_user) then return; end if;
  if coalesce(p_data ->> 'kind', '') not in ('moderation', 'appeal') and in_quiet_hours(p_user) then return; end if;
  insert into push_queue (user_id, title, body, data, collapse) values (p_user, left(p_title, 80), left(p_body, 160), coalesce(p_data, '{}'::jsonb), p_collapse)
    on conflict (user_id, collapse) where collapse is not null and claimed_at is null do nothing;
end $$;
revoke all on function public.push_enqueue(uuid, text, text, jsonb, text) from public, anon, authenticated;

-- =================================================================================================
-- Faster leaderboards and shared streaks (same results). Each person's completed days are loaded
-- once instead of one lookup per day, and the group is counted per day in a single query.
-- =================================================================================================
-- Days this person completed (xp track: qualifying server-checked XP; otherwise valid/approved check-ins).
create or replace function public.challenge_done_days(e events, uid uuid) returns date[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct d order by d), '{}') from (
    select x.day as d from xp_events x where e.track = 'xp' and x.user_id = uid and x.day between e.starts and e.ends
      and x.source not in ('reflection', 'reset') and (cardinality(e.sources) = 0 or x.source = any(e.sources))
    union all
    select c.day from challenge_checkins c where e.track <> 'xp' and c.event_id = e.id and c.user_id = uid and c.status in ('valid', 'approved')
  ) s
$$;
revoke all on function public.challenge_done_days(events, uuid) from public, anon, authenticated;

-- Was a period met, given the completed days? (daily: that day; weekly: enough scheduled days that week)
create or replace function public.challenge_met_in(e events, days date[], p_start date, p_end date) returns boolean language sql immutable as $$
  select case when e.frequency = 'weekly'
    then (select count(*) from unnest(days) d where d between greatest(p_start, e.starts) and least(p_end, e.ends) and not (extract(dow from d)::int = any(e.rest_days))) >= e.per_week
    else p_start = any(days) end
$$;

create or replace function public.challenge_person(e events, uid uuid) returns table (done int, pending int, streak int, best int, today_done boolean, verified int)
language plpgsql stable security definer set search_path = public as $$
declare t date := utc_today(); r record; run int := 0; cur int := 0; b int := 0; first boolean := true; days date[];
begin
  days := challenge_done_days(e, uid);
  done := case when e.track = 'xp' then (select count(*)::int from unnest(days) d where d <= least(e.ends, t))
          else (select count(*)::int from unnest(days) d where d <= t + 1) end;
  pending := (select count(*)::int from challenge_checkins c where c.event_id = e.id and c.user_id = uid and c.status = 'pending');
  verified := (select count(*)::int from challenge_checkins c where c.event_id = e.id and c.user_id = uid and c.status in ('valid', 'approved') and (c.verified or c.status = 'approved'));
  today_done := case when e.frequency = 'weekly' then challenge_met_in(e, days, date_trunc('week', t)::date, date_trunc('week', t)::date + 6) else t = any(days) end;
  for r in select * from challenge_periods(e, t) order by p_start desc loop
    if challenge_met_in(e, days, r.p_start, r.p_end) then cur := cur + 1;
    elsif first and r.p_end >= t then null; -- today / this week still open
    else exit; end if;
    first := false;
  end loop;
  streak := cur;
  for r in select * from challenge_periods(e, t) order by p_start loop
    if challenge_met_in(e, days, r.p_start, r.p_end) then run := run + 1; b := greatest(b, run); else if r.p_end < t then run := 0; end if; end if;
  end loop;
  best := b;
  return next;
end $$;
revoke all on function public.challenge_person(events, uuid) from public, anon, authenticated;

-- How many eligible members (and how many met the period): one query per period.
create or replace function public.challenge_group_period(e events, p_team uuid, p_start date, p_end date, out n int, out d int) language sql stable security definer set search_path = public as $$
  select count(*)::int,
    count(*) filter (where (
      case when e.track = 'xp' then
        (select count(distinct x.day) from xp_events x where x.user_id = p.user_id and x.day between greatest(p_start, e.starts) and least(p_end, e.ends)
           and not (extract(dow from x.day)::int = any(e.rest_days)) and x.source not in ('reflection', 'reset') and (cardinality(e.sources) = 0 or x.source = any(e.sources)))
      else
        (select count(*) from challenge_checkins c where c.event_id = e.id and c.user_id = p.user_id and c.day between greatest(p_start, e.starts) and least(p_end, e.ends)
           and not (extract(dow from c.day)::int = any(e.rest_days)) and c.status in ('valid', 'approved'))
      end) >= case when e.frequency = 'weekly' then e.per_week else 1 end)::int
  from event_participants p
  where p.event_id = e.id and not p.removed and p.joined_at::date <= p_end
    and (p.left_at is null or p.left_at::date > p_start) and (p_team is null or p.team_id = p_team)
$$;
revoke all on function public.challenge_group_period(events, uuid, date, date) from public, anon, authenticated;

create or replace function public.challenge_group(p_event text, p_team uuid default null)
returns table (current int, best int, success_days int, period_no int, periods_total int, members int, done_now int, needed_now int, rule text, next_milestone int)
language plpgsql stable security definer set search_path = public as $$
declare e events; t date := utc_today(); r record; g record; need int; ok boolean; run int := 0; b int := 0; tot int := 0; cur int := 0;
  first boolean := true; still boolean := true; cnt int := 0; seq jsonb := '[]'::jsonb; i int;
begin
  select * into e from events where id = p_event;
  if e.id is null then return; end if;
  -- Count each period once (newest first), then derive the current streak, best run and totals.
  for r in select * from challenge_periods(e, t) order by p_start desc loop
    cnt := cnt + 1;
    g := challenge_group_period(e, p_team, r.p_start, r.p_end);
    need := case e.streak_rule when 'all' then g.n when 'percent' then ceil(g.n * e.streak_percent / 100.0)::int else e.streak_target end;
    ok := g.n > 0 and g.d >= greatest(need, 1);
    if first then members := g.n; done_now := g.d; needed_now := greatest(need, 1); end if;
    if still then
      if ok then cur := cur + 1; elsif first and r.p_end >= t then null; else still := false; end if;
    end if;
    -- oldest-first sequence for the best run: true = met, false = missed, null = still open
    seq := jsonb_build_array(case when ok then true when first and r.p_end >= t then null else false end) || seq;
    first := false;
  end loop;
  for i in 0 .. jsonb_array_length(seq) - 1 loop
    if seq -> i = 'true'::jsonb then run := run + 1; tot := tot + 1; b := greatest(b, run);
    elsif seq -> i = 'false'::jsonb then run := 0; end if;
  end loop;
  current := cur;
  best := b; success_days := tot; period_no := cnt;
  periods_total := (select count(*)::int from challenge_periods(e, e.ends));
  rule := case e.streak_rule when 'all' then 'Everyone completes' when 'percent' then e.streak_percent || '% of members complete' else 'Group reaches ' || e.streak_target || ' completions' end;
  next_milestone := (select min(m) from unnest(e.milestones) m where m > cur);
  return next;
end $$;
