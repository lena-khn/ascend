-- Product analytics and error reports, kept in ASCEND's own database (no third-party tracker).
--
-- What is stored: an event name (e.g. 'habit_complete'), a few numbers or short codes (e.g. which
-- screen, which step), the app version and platform. Never habit or goal titles, notes, messages,
-- anything from Break Bad Habits or Quit Counter, or anything typed by the person. Users can switch
-- usage data off in Settings; error reports are always sent (they hold no personal content).
--
-- Privacy rules, enforced here:
--   * Only signed-in people can write, and only rows for themselves. Nobody can read these tables
--     through the app (no select policy); founders read the private.* views in the SQL editor.
--   * At most 600 events and 60 error reports per person per hour, sizes capped.
--   * Everything older than 400 days is deleted by telemetry_prune() (scheduled when pg_cron is on).
--   * Deleting an account deletes its rows (on delete cascade).

create table public.app_events (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (name ~ '^[a-z][a-z0-9_]{1,47}$'),
  props jsonb not null default '{}'::jsonb check (jsonb_typeof(props) = 'object' and pg_column_size(props) < 1024),
  session text check (session is null or length(session) <= 40),
  app_version text check (app_version is null or length(app_version) <= 40),
  platform text check (platform is null or platform in ('android', 'ios', 'web')),
  at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index app_events_user_at on public.app_events (user_id, at);
create index app_events_name_at on public.app_events (name, at);

create table public.app_errors (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  message text not null check (length(message) between 1 and 1000),
  stack text check (stack is null or length(stack) <= 8000),
  fatal boolean not null default false,
  screen text check (screen is null or length(screen) <= 120),
  app_version text check (app_version is null or length(app_version) <= 40),
  platform text check (platform is null or platform in ('android', 'ios', 'web')),
  at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index app_errors_at on public.app_errors (at);

alter table public.app_events enable row level security;
alter table public.app_errors enable row level security;
create policy "add own events" on public.app_events for insert to authenticated with check (user_id = auth.uid());
create policy "add own errors" on public.app_errors for insert to authenticated with check (user_id = auth.uid());
-- No select, update or delete policies: rows are write-only from the app.
revoke all on public.app_events, public.app_errors from anon;
revoke all on public.app_events, public.app_errors from authenticated;
grant insert (name, props, session, app_version, platform, at) on public.app_events to authenticated;
grant insert (message, stack, fatal, screen, app_version, platform, at) on public.app_errors to authenticated;

-- Rate limits and sane timestamps (a phone's clock can be wrong; queued events can be a few days old).
create or replace function public.trg_telemetry_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  -- The owner is always the signed-in person (server jobs, with no signed-in person, keep theirs).
  new.user_id := coalesce(auth.uid(), new.user_id);
  if new.at > now() + interval '10 minutes' or new.at < now() - interval '14 days' then new.at := now(); end if;
  if tg_table_name = 'app_events' then
    select count(*) into n from app_events where user_id = new.user_id and created_at > now() - interval '1 hour';
    if n >= 600 then return null; end if; -- dropped quietly: analytics must never break the app
  else
    select count(*) into n from app_errors where user_id = new.user_id and created_at > now() - interval '1 hour';
    if n >= 60 then return null; end if;
  end if;
  return new;
end $$;
create trigger app_events_guard before insert on public.app_events for each row execute function public.trg_telemetry_guard();
create trigger app_errors_guard before insert on public.app_errors for each row execute function public.trg_telemetry_guard();

create or replace function public.telemetry_prune() returns void language sql security definer set search_path = public as $$
  delete from app_events where at < now() - interval '400 days';
  delete from app_errors where at < now() - interval '400 days';
$$;
revoke all on function public.telemetry_prune() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('ascend-telemetry-prune', '17 3 * * *', 'select public.telemetry_prune()');
  end if;
end $$;

-- ---- Founder reports (SQL editor only; the private schema is not exposed to the app) ----------------
create schema if not exists private;

-- Daily, weekly and monthly active people (anyone who opened the app).
create or replace view private.active_users as
  select d::date as day,
    (select count(distinct user_id) from public.app_events where name = 'app_open' and at >= d and at < d + interval '1 day') as dau,
    (select count(distinct user_id) from public.app_events where name = 'app_open' and at >= d - interval '6 days' and at < d + interval '1 day') as wau,
    (select count(distinct user_id) from public.app_events where name = 'app_open' and at >= d - interval '29 days' and at < d + interval '1 day') as mau
  from generate_series(date_trunc('day', now()) - interval '29 days', date_trunc('day', now()), interval '1 day') d
  order by day desc;

-- Retention by sign-up week: share of people who came back on day 1, 7 and 30 after their first open.
create or replace view private.retention as
  with first_open as (select user_id, min(at)::date as d0 from public.app_events where name = 'app_open' group by user_id),
  days as (select distinct user_id, at::date as d from public.app_events where name = 'app_open')
  select date_trunc('week', f.d0)::date as cohort_week, count(*) as people,
    round(100.0 * count(*) filter (where exists (select 1 from days x where x.user_id = f.user_id and x.d = f.d0 + 1)) / count(*), 1) as day1_pct,
    round(100.0 * count(*) filter (where exists (select 1 from days x where x.user_id = f.user_id and x.d between f.d0 + 7 and f.d0 + 8)) / count(*), 1) as day7_pct,
    round(100.0 * count(*) filter (where exists (select 1 from days x where x.user_id = f.user_id and x.d between f.d0 + 28 and f.d0 + 32)) / count(*), 1) as day30_pct
  from first_open f group by 1 order by 1 desc;

-- Onboarding: how many people reach each step, in order.
create or replace view private.onboarding_funnel as
  select props->>'step' as step, min((props->>'index')::int) as step_index, count(distinct user_id) as people
  from public.app_events where name = 'onboarding_step' group by 1
  union all
  select 'finished', 99, count(distinct user_id) from public.app_events where name = 'onboarding_done'
  order by step_index;

-- What people actually use: events and screens over the last 30 days.
create or replace view private.feature_usage as
  select name, coalesce(props->>'screen', '') as screen, count(*) as events, count(distinct user_id) as people
  from public.app_events where at > now() - interval '30 days'
  group by 1, 2 order by people desc, events desc;

-- Errors, grouped by message, newest first.
create or replace view private.top_errors as
  select left(message, 160) as message, bool_or(fatal) as ever_fatal, count(*) as times, count(distinct user_id) as people,
    max(at) as last_seen, (array_agg(app_version order by at desc))[1] as latest_version, (array_agg(screen order by at desc))[1] as last_screen
  from public.app_errors where at > now() - interval '30 days'
  group by 1 order by people desc, times desc;

revoke all on all tables in schema private from public, anon, authenticated;
