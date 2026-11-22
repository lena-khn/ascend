-- Pre-launch waitlist for the ASCEND website (website/ folder, deployed on Vercel).
--
-- Only the website's server function writes here, using the project's secret (service role)
-- key. Row-level security is on with no policies, so the app's publishable key can neither
-- read nor write these tables. All access goes through the three functions below, which only
-- the service role may execute.

create table public.waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null check (length(email) between 3 and 254 and email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  first_name text check (first_name is null or length(first_name) between 1 and 60),
  referral_code text not null unique,            -- this member's personal invite code
  referred_by text references public.waitlist (referral_code) on delete set null,
  source text check (source is null or length(source) <= 80),  -- utm_source or referring site
  status text not null default 'waiting' check (status in ('waiting','invited','joined')),
  consent_at timestamptz not null,                -- when they accepted the privacy notice
  consent_version text not null,
  ip_hash text,                                   -- salted SHA-256 of the IP, for abuse limits only
  created_at timestamptz not null default now()
);

create unique index waitlist_email_key on public.waitlist (email);
create index waitlist_referred_by_idx on public.waitlist (referred_by);
create index waitlist_ip_recent_idx on public.waitlist (ip_hash, created_at);

-- Every sign-up attempt (including duplicates) per hashed IP, kept for a day, to slow down
-- bots and email-enumeration attempts.
create table public.waitlist_attempts (
  ip_hash text not null,
  at timestamptz not null default now()
);
create index waitlist_attempts_idx on public.waitlist_attempts (ip_hash, at);

alter table public.waitlist enable row level security;
alter table public.waitlist_attempts enable row level security;
revoke all on public.waitlist, public.waitlist_attempts from anon, authenticated;

-- Join the waitlist. Returns one of:
--   {"status":"joined","code":"…","referrals":0}
--   {"status":"exists"}          email already on the list (no details are revealed)
--   {"status":"rate_limited"}    too many attempts from this IP
create or replace function public.waitlist_join(
  p_email text,
  p_first_name text,
  p_referred_by text,
  p_source text,
  p_ip_hash text,
  p_consent_version text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(p_email));
  v_code text;
  v_ref text;
  v_attempts int;
begin
  if p_ip_hash is not null then
    delete from waitlist_attempts where at < now() - interval '1 day';
    select count(*) into v_attempts from waitlist_attempts
      where ip_hash = p_ip_hash and at > now() - interval '1 hour';
    if v_attempts >= 10 then
      return jsonb_build_object('status', 'rate_limited');
    end if;
    insert into waitlist_attempts (ip_hash) values (p_ip_hash);
  end if;

  if exists (select 1 from waitlist where email = v_email) then
    return jsonb_build_object('status', 'exists');
  end if;

  -- Only credit referral codes that really exist.
  select referral_code into v_ref from waitlist where referral_code = upper(nullif(trim(p_referred_by), ''));

  loop
    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
    exit when not exists (select 1 from waitlist where referral_code = v_code);
  end loop;

  begin
    insert into waitlist (email, first_name, referral_code, referred_by, source, consent_at, consent_version, ip_hash)
    values (v_email, nullif(trim(p_first_name), ''), v_code, v_ref, nullif(trim(p_source), ''), now(), p_consent_version, p_ip_hash);
  exception when unique_violation then
    -- Two simultaneous requests for the same email: the other one won.
    return jsonb_build_object('status', 'exists');
  end;

  return jsonb_build_object('status', 'joined', 'code', v_code, 'referrals', 0);
end;
$$;

-- Referral count for a member's own code (the code is only shown to the person who signed up).
create or replace function public.waitlist_status(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case when w.id is null then jsonb_build_object('status', 'not_found')
    else jsonb_build_object(
      'status', 'found',
      'referrals', (select count(*) from waitlist r where r.referred_by = w.referral_code),
      'first_name', w.first_name)
  end
  from (select 1) one
  left join waitlist w on w.referral_code = upper(trim(p_code));
$$;

-- Self-service removal: anyone holding their personal code can delete their entry.
create or replace function public.waitlist_leave(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted int;
begin
  delete from waitlist where referral_code = upper(trim(p_code));
  get diagnostics v_deleted = row_count;
  return jsonb_build_object('status', case when v_deleted > 0 then 'removed' else 'not_found' end);
end;
$$;

revoke all on function public.waitlist_join(text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.waitlist_status(text) from public, anon, authenticated;
revoke all on function public.waitlist_leave(text) from public, anon, authenticated;
grant execute on function public.waitlist_join(text, text, text, text, text, text) to service_role;
grant execute on function public.waitlist_status(text) to service_role;
grant execute on function public.waitlist_leave(text) to service_role;
