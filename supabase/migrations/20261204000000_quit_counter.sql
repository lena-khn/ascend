-- Quit Counter: timers for things a person chose to quit or cut down (alcohol, nicotine, gaming…).
--
-- Privacy rules, enforced here:
--   * Every row belongs to one user and RLS only ever shows it to that user. No public view,
--     no security-definer function and no leaderboard, feed or ranking reads these tables.
--   * Notes, reflections, triggers and the "why" stay on the phone (and in an end-to-end encrypted
--     backup if the user has one). The server keeps only what it needs to restore timers and to
--     guarantee a milestone is recorded once: start times, earlier periods, milestones reached.
--   * Quit milestone XP is personal. award_xp() writes it to private_xp_events, not xp_events, so it
--     counts toward the player's own level on the phone but never toward leaderboards, leagues,
--     guilds, challenges, lifetime_xp() or anything else another player can see.

create table public.quit_timers (
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  id text not null check (length(id) between 4 and 64),
  category text not null check (category in ('alcohol','vaping','cigarettes','nicotine','drugs','social','gaming','spending','custom')),
  title text not null check (length(title) between 1 and 80),
  goal text not null check (goal in ('quit','reduce')),
  started_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  -- Money/usage estimates and reduction limit (numbers and units only, never free text notes).
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) < 4096),
  primary key (user_id, id)
);

create table public.quit_periods (
  user_id uuid not null default auth.uid(),
  timer_id text not null,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  primary key (user_id, timer_id, started_at),
  check (ended_at >= started_at),
  foreign key (user_id, timer_id) references public.quit_timers (user_id, id) on delete cascade
);

-- One row per timer per milestone, ever: the primary key is the "never twice" guarantee.
create table public.quit_milestones (
  user_id uuid not null default auth.uid(),
  timer_id text not null,
  hours int not null check (hours between 1 and 438000),
  achieved_at timestamptz not null default now(),
  primary key (user_id, timer_id, hours),
  foreign key (user_id, timer_id) references public.quit_timers (user_id, id) on delete cascade
);

-- Personal XP that must never reach rankings. Same shape as xp_events, separate table on purpose.
create table public.private_xp_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  amount int not null check (amount > 0 and amount <= 150),
  label text not null,
  source text not null check (source in ('quit')),
  ref text not null,
  created_at timestamptz not null default now(),
  unique (user_id, ref)
);

alter table public.quit_timers enable row level security;
alter table public.quit_periods enable row level security;
alter table public.quit_milestones enable row level security;
alter table public.private_xp_events enable row level security;

create policy "own quit timers" on public.quit_timers for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own quit periods" on public.quit_periods for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
-- Milestones can be added and (with their timer, or by the owner) deleted, but never edited.
create policy "read own quit milestones" on public.quit_milestones for select to authenticated using (user_id = auth.uid());
create policy "add own quit milestones" on public.quit_milestones for insert to authenticated with check (user_id = auth.uid());
create policy "delete own quit milestones" on public.quit_milestones for delete to authenticated using (user_id = auth.uid());
create policy "read own private xp" on public.private_xp_events for select to authenticated using (user_id = auth.uid());
-- No insert policy on private_xp_events: only award_xp() writes it.

revoke all on public.quit_timers, public.quit_periods, public.quit_milestones, public.private_xp_events from anon;
revoke update on public.quit_milestones from authenticated;
revoke insert, update, delete on public.private_xp_events from authenticated;

create or replace function public.quit_touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger quit_touch before update on public.quit_timers for each row execute function public.quit_touch();

-- "Delete everything" / turning the cloud copy off: removes every quit row for the caller.
create or replace function public.quit_wipe() returns void language sql security invoker set search_path = public as $$
  delete from quit_timers where user_id = auth.uid();
$$;
revoke all on function public.quit_wipe() from public, anon;
grant execute on function public.quit_wipe() to authenticated;

-- award_xp: unchanged for every existing source; adds 'quit', which goes to the private ledger.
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
  if p_source not in ('habit','task','routine','milestone','goal','quest','weekly','checkin','reflection','comeback','workout','focus','reading','reset','boss') then raise exception 'bad source'; end if;
  if exists (select 1 from xp_events where user_id = auth.uid() and ref = p_ref) then return 0; end if;
  select coalesce(sum(amount), 0) into earned from xp_events where user_id = auth.uid() and day = today and source not in ('milestone','goal','boss');
  granted := case when p_source in ('milestone','goal') then least(p_amount, 150) when p_source = 'boss' then least(p_amount, 300) else greatest(0, least(p_amount, 300 - earned)) end;
  if granted > 0 then
    insert into xp_events (user_id, amount, label, source, ref) values (auth.uid(), granted, p_label, p_source, p_ref);
  end if;
  return granted;
end $$;
revoke all on function public.award_xp(int, text, text, text) from public, anon;
grant execute on function public.award_xp(int, text, text, text) to authenticated;
