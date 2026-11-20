-- ASCEND initial schema. Every table has row-level security; users only see their own
-- rows, except public profile fields, community messages they can access, and leaderboards.
-- XP is written only by the award_xp() function, which enforces the daily cap server-side.

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null default '',
  areas text[] not null default '{}',
  faith text,                       -- private: never exposed in leaderboards or public views
  paths text[] not null default '{}',
  minutes int not null default 30,
  wake time not null default '06:30',
  sleep time not null default '23:00',
  private_profile boolean not null default false,
  premium_plan text check (premium_plan in ('monthly','annual')),
  premium_renews date,
  created_at timestamptz not null default now()
);

create table public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  title text not null check (length(title) between 1 and 120),
  pillar text not null,
  icon text not null,
  difficulty text not null check (difficulty in ('easy','medium','hard')),
  days int[] not null,
  at_time time not null,
  kind text not null default 'build' check (kind in ('build','break')),
  why text,
  is_private boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.habit_logs (
  habit_id uuid not null references public.habits on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (habit_id, day)
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  title text not null,
  day date not null,
  priority text not null check (priority in ('high','normal','low')),
  at_time time,
  done_at timestamptz,
  goal_id uuid,
  created_at timestamptz not null default now()
);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  title text not null,
  why text,
  pillar text not null,
  term text not null check (term in ('short','long')),
  deadline date not null,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  title text not null,
  done_at timestamptz,
  position int not null default 0
);

create table public.xp_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  day date not null default (now() at time zone 'utc')::date,
  amount int not null check (amount > 0 and amount <= 300),
  label text not null,
  source text not null,
  ref text not null,
  created_at timestamptz not null default now(),
  unique (user_id, ref)
);

create table public.check_ins (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  completed text not null,
  struggled text,
  win text,
  next text,
  shared boolean not null default true,
  primary key (user_id, day)
);

create table public.reflections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('gratitude','reflection')),
  body text not null,
  created_at timestamptz not null default now()
);

create table public.arcs (
  user_id uuid primary key references auth.users on delete cascade,
  challenge_id text not null,
  start_day date not null,
  days int not null check (days between 7 and 365),
  rules jsonb not null,
  why text,
  share_with_group boolean not null default true,
  signed_at timestamptz
);

create table public.community_messages (
  id bigint generated always as identity primary key,
  community_id text not null,
  channel text not null,
  user_id uuid not null references auth.users on delete cascade,
  body text not null check (length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  hidden boolean not null default false
);

create table public.blocks (
  user_id uuid not null references auth.users on delete cascade,
  blocked_id uuid not null references auth.users on delete cascade,
  primary key (user_id, blocked_id)
);

create table public.reports (
  id bigint generated always as identity primary key,
  reporter_id uuid not null references auth.users on delete cascade,
  message_id bigint references public.community_messages on delete set null,
  reason text not null,
  created_at timestamptz not null default now()
);

-- ---- RLS ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.habits enable row level security;
alter table public.habit_logs enable row level security;
alter table public.tasks enable row level security;
alter table public.goals enable row level security;
alter table public.milestones enable row level security;
alter table public.xp_events enable row level security;
alter table public.check_ins enable row level security;
alter table public.reflections enable row level security;
alter table public.arcs enable row level security;
alter table public.community_messages enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;

create policy "own profile" on public.profiles for all using (auth.uid() = id) with check (auth.uid() = id);
create policy "own habits" on public.habits for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own logs" on public.habit_logs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own tasks" on public.tasks for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own goals" on public.goals for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own milestones" on public.milestones for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "read own xp" on public.xp_events for select using (auth.uid() = user_id); -- no insert policy: only award_xp() writes
create policy "own check-ins" on public.check_ins for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own reflections" on public.reflections for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own arc" on public.arcs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own blocks" on public.blocks for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "file reports" on public.reports for insert with check (auth.uid() = reporter_id);

-- Lifetime XP and the community a user can read/write.
create or replace function public.lifetime_xp(uid uuid) returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(amount), 0)::int from xp_events where user_id = uid
$$;

create or replace function public.community_min_xp(cid text) returns int language sql immutable as $$
  select case cid when 'camp' then 0 when 'rise' then 500 when 'hall' then 1500 when 'den' then 3500
    when 'circle' then 7000 when 'masters' then 12000 when 'legends' then 20000 else 2147483647 end
$$;

create policy "read unlocked communities" on public.community_messages for select
  using (not hidden and public.lifetime_xp(auth.uid()) >= public.community_min_xp(community_id)
         and not exists (select 1 from public.blocks b where b.user_id = auth.uid() and b.blocked_id = community_messages.user_id));
create policy "post in unlocked communities" on public.community_messages for insert
  with check (auth.uid() = user_id and public.lifetime_xp(auth.uid()) >= public.community_min_xp(community_id));

-- Award XP with the 300/day cap and one reward per ref. Returns XP actually granted.
create or replace function public.award_xp(p_amount int, p_label text, p_source text, p_ref text)
returns int language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'utc')::date;
  earned int;
  granted int;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_source not in ('habit','task','routine','milestone','goal','quest','weekly','checkin','reflection','comeback') then raise exception 'bad source'; end if;
  if exists (select 1 from xp_events where user_id = auth.uid() and ref = p_ref) then return 0; end if;
  select coalesce(sum(amount), 0) into earned from xp_events where user_id = auth.uid() and day = today and source not in ('milestone','goal');
  granted := case when p_source in ('milestone','goal') then least(p_amount, 150) else greatest(0, least(p_amount, 300 - earned)) end;
  if granted > 0 then
    insert into xp_events (user_id, amount, label, source, ref) values (auth.uid(), granted, p_label, p_source, p_ref);
  end if;
  return granted;
end $$;

-- Public leaderboard: weekly XP, excludes private profiles and never includes spiritual activity.
create or replace view public.weekly_leaderboard with (security_invoker = false) as
  select p.id, p.name, sum(x.amount)::int as xp
  from xp_events x join profiles p on p.id = x.user_id
  where x.day >= (now() at time zone 'utc')::date - 6 and not p.private_profile and x.source <> 'reflection'
  group by p.id, p.name;

grant select on public.weekly_leaderboard to authenticated;
