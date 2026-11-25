-- Premium promotion popup: server-side settings and conversion analytics.
--
--   public.remote_config          small public settings the app reads at start-up (no secrets: those
--                                 stay in private.app_config). Anyone can read; only the service role
--                                 or the SQL editor can change them, so no release is needed.
--   public.premium_promo_events   one row per popup event (impression, dismiss, upgrade click,
--                                 subscription...). Users can insert their own rows only and can't
--                                 read, change or delete any.
--   private.premium_promo_funnel  daily funnel for the team (not exposed to the app).
--
-- Switch the popup from the SQL editor, e.g.:
--   update public.remote_config set value = value || '{"mode":"every_open"}' where key = 'premium_popup';
--   update public.remote_config set value = value || '{"mode":"custom","max_per_day":2,"min_gap_minutes":240}' where key = 'premium_popup';
--   update public.remote_config set value = value || '{"enabled":false}' where key = 'premium_popup';
-- Keys: enabled (bool), mode ('four_daily' | 'every_open' | 'custom'), max_per_day (custom, 1–24),
-- min_gap_minutes (four_daily and custom), dismiss_cooldown_minutes, delay_seconds, session_gap_minutes.

create schema if not exists private;

create table if not exists public.remote_config (
  key text primary key check (key ~ '^[a-z0-9_]{1,64}$'),
  value jsonb not null default '{}'::jsonb check (jsonb_typeof(value) = 'object'),
  description text,
  updated_at timestamptz not null default now()
);
alter table public.remote_config enable row level security;
revoke all on public.remote_config from public, anon, authenticated;
grant select on public.remote_config to anon, authenticated;
grant all on public.remote_config to service_role;
drop policy if exists "anyone reads remote config" on public.remote_config;
create policy "anyone reads remote config" on public.remote_config for select to anon, authenticated using (true);

create or replace function private.touch_remote_config() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists remote_config_touch on public.remote_config;
create trigger remote_config_touch before update on public.remote_config for each row execute function private.touch_remote_config();

insert into public.remote_config (key, value, description) values (
  'premium_popup',
  '{"enabled": true, "mode": "four_daily", "max_per_day": 4, "min_gap_minutes": 180, "dismiss_cooldown_minutes": 60, "delay_seconds": 4, "session_gap_minutes": 30}',
  'Premium popup for Free users. mode: four_daily | every_open | custom (uses max_per_day and min_gap_minutes).'
) on conflict (key) do nothing;

create table if not exists public.premium_promo_events (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  event text not null check (event in ('impression', 'dismiss', 'upgrade_click', 'subscribed', 'restore_click', 'restored', 'purchase_cancelled', 'purchase_failed')),
  mode text check (mode in ('four_daily', 'every_open', 'custom')),
  -- Where it happened: 'popup', or 'premium' for the full sheet opened from the popup.
  surface text not null default 'popup' check (surface in ('popup', 'premium')),
  detail text check (char_length(detail) <= 200),
  platform text check (platform in ('android', 'ios', 'web')),
  session_id text check (char_length(session_id) <= 64),
  created_at timestamptz not null default now()
);
create index if not exists premium_promo_events_time on public.premium_promo_events (created_at);
create index if not exists premium_promo_events_user on public.premium_promo_events (user_id, created_at);
alter table public.premium_promo_events enable row level security;
revoke all on public.premium_promo_events from public, anon, authenticated;
grant insert (event, mode, surface, detail, platform, session_id) on public.premium_promo_events to authenticated;
grant all on public.premium_promo_events to service_role;
drop policy if exists "insert own promo events" on public.premium_promo_events;
create policy "insert own promo events" on public.premium_promo_events for insert to authenticated with check (user_id = auth.uid());
-- No select/update/delete policy or grant: the app only writes, the team reads with the service role.

-- Keep the numbers honest: a 'subscribed' / 'restored' row needs a live server-verified entitlement,
-- and nobody can flood the table (at most 200 events per user per day).
create or replace function private.check_promo_event() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.event in ('subscribed', 'restored') and not exists (
    select 1 from public.entitlements e where e.user_id = new.user_id and e.premium and (e.expires_at is null or e.expires_at > now())
  ) then
    raise exception 'no active Premium entitlement' using errcode = 'check_violation';
  end if;
  if (select count(*) from public.premium_promo_events p where p.user_id = new.user_id and p.created_at > now() - interval '1 day') >= 200 then
    raise exception 'too many promo events' using errcode = 'check_violation';
  end if;
  new.created_at := now();
  return new;
end $$;
revoke all on function private.check_promo_event() from public, anon, authenticated;
drop trigger if exists premium_promo_events_check on public.premium_promo_events;
create trigger premium_promo_events_check before insert on public.premium_promo_events for each row execute function private.check_promo_event();

-- Daily funnel: impressions → upgrade clicks → verified subscriptions, per mode.
create or replace view private.premium_promo_funnel as
select
  date_trunc('day', created_at)::date as day,
  mode,
  count(*) filter (where event = 'impression') as impressions,
  count(distinct user_id) filter (where event = 'impression') as people_reached,
  count(*) filter (where event = 'dismiss') as dismissals,
  count(*) filter (where event = 'upgrade_click') as upgrade_clicks,
  count(*) filter (where event = 'subscribed') as subscriptions,
  round(100.0 * count(*) filter (where event = 'upgrade_click') / nullif(count(*) filter (where event = 'impression'), 0), 2) as click_rate_pct,
  round(100.0 * count(*) filter (where event = 'subscribed') / nullif(count(*) filter (where event = 'impression'), 0), 2) as conversion_pct
from public.premium_promo_events
group by 1, 2;
revoke all on private.premium_promo_funnel from public, anon, authenticated;
