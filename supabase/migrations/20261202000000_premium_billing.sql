-- ASCEND Premium through Google Play Billing.
--
-- The source of truth for Premium is this server-side entitlement. Only the `play-billing`
-- Edge Function (service role) writes it, after checking the purchase token with the Google Play
-- Developer API. Renewals, cancellations, holds, refunds and revocations arrive through Real-time
-- Developer Notifications (Pub/Sub → the `play-rtdn` Edge Function) and are re-checked with Google too.
--
--   private.play_purchases  one row per Play purchase token (tokens never leave the server)
--   public.entitlements     one row per user: what the app reads. Users can read their own row only,
--                           and nobody but the service role can write it.
--
-- Premium never touches XP, levels, ranks or leaderboards: nothing in those functions reads these tables.

create schema if not exists private;

create table if not exists private.play_purchases (
  purchase_token text primary key,
  user_id uuid not null references auth.users on delete cascade,
  product_id text not null,
  base_plan text check (base_plan in ('monthly', 'annual')),
  -- Normalised Play subscription state (see the Edge Function's mapping).
  state text not null check (state in ('pending', 'active', 'grace', 'on_hold', 'paused', 'canceled', 'expired', 'revoked', 'replaced')),
  expires_at timestamptz,
  auto_renewing boolean not null default false,
  linked_purchase_token text,
  order_id text,
  acknowledged boolean not null default false,
  test_purchase boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists play_purchases_user on private.play_purchases (user_id);
revoke all on private.play_purchases from public, anon, authenticated;

create table if not exists public.entitlements (
  user_id uuid primary key references auth.users on delete cascade,
  premium boolean not null default false,
  plan text check (plan in ('monthly', 'annual')),
  status text not null default 'none' check (status in ('none', 'pending', 'active', 'grace', 'on_hold', 'paused', 'canceled', 'expired', 'revoked', 'replaced')),
  expires_at timestamptz,
  auto_renewing boolean not null default false,
  since timestamptz,
  source text not null default 'google_play',
  updated_at timestamptz not null default now()
);
alter table public.entitlements enable row level security;
revoke all on public.entitlements from public, anon, authenticated;
grant select on public.entitlements to authenticated;
grant all on public.entitlements to service_role;
drop policy if exists "read own entitlement" on public.entitlements;
create policy "read own entitlement" on public.entitlements for select to authenticated using (auth.uid() = user_id);
-- No insert/update/delete policies and no grants: clients can never write an entitlement.

-- States that give Premium while the paid period has not ended. A cancelled subscription keeps
-- Premium until its expiry; grace period keeps it while Google retries the payment.
create or replace function private.play_state_entitled(p_state text) returns boolean language sql immutable as $$
  select p_state in ('active', 'grace', 'canceled')
$$;

-- Recompute a user's entitlement from all of their purchase tokens (they may have more than one
-- after resubscribing). Time-based expiry is also applied in `premium_active` below, so a missed
-- notification can never extend Premium past the paid period.
create or replace function private.entitlement_refresh(p_user uuid) returns public.entitlements
language plpgsql security definer set search_path = public, private as $$
declare best private.play_purchases; latest private.play_purchases; first_paid timestamptz; r public.entitlements;
begin
  select * into best from private.play_purchases
   where user_id = p_user and private.play_state_entitled(state) and expires_at > now()
   order by expires_at desc limit 1;
  select * into latest from private.play_purchases where user_id = p_user order by updated_at desc limit 1;
  select min(created_at) into first_paid from private.play_purchases
   where user_id = p_user and state not in ('pending', 'revoked');

  insert into public.entitlements as e (user_id, premium, plan, status, expires_at, auto_renewing, since, updated_at)
  values (
    p_user,
    best.purchase_token is not null,
    coalesce(best.base_plan, latest.base_plan),
    coalesce(best.state, latest.state, 'none'),
    coalesce(best.expires_at, latest.expires_at),
    coalesce(best.auto_renewing, false),
    case when best.purchase_token is not null then first_paid end,
    now())
  on conflict (user_id) do update set
    premium = excluded.premium, plan = excluded.plan, status = excluded.status, expires_at = excluded.expires_at,
    auto_renewing = excluded.auto_renewing, since = coalesce(e.since, excluded.since), updated_at = now()
  returning * into r;
  if not r.premium then update public.entitlements set since = null where user_id = p_user returning * into r; end if;
  return r;
end $$;
revoke all on function private.entitlement_refresh(uuid) from public, anon, authenticated;

-- Record a purchase token the Edge Function has just verified with Google.
-- A token belongs to the account that first verified it; another account cannot claim it.
create or replace function public.billing_apply_play(
  p_user uuid, p_token text, p_product text, p_base_plan text, p_state text, p_expires timestamptz,
  p_auto_renewing boolean, p_linked_token text default null, p_order_id text default null,
  p_acknowledged boolean default false, p_test boolean default false
) returns public.entitlements
language plpgsql security definer set search_path = public, private as $$
declare owner uuid;
begin
  if p_user is null or coalesce(p_token, '') = '' then raise exception 'user and purchase token are required'; end if;
  select user_id into owner from private.play_purchases where purchase_token = p_token;
  if owner is not null and owner <> p_user then
    raise exception 'This purchase belongs to another ASCEND account' using errcode = '42501';
  end if;

  insert into private.play_purchases as p (purchase_token, user_id, product_id, base_plan, state, expires_at, auto_renewing,
    linked_purchase_token, order_id, acknowledged, test_purchase)
  values (p_token, p_user, p_product, p_base_plan, p_state, p_expires, coalesce(p_auto_renewing, false),
    p_linked_token, p_order_id, coalesce(p_acknowledged, false), coalesce(p_test, false))
  on conflict (purchase_token) do update set
    product_id = excluded.product_id, base_plan = coalesce(excluded.base_plan, p.base_plan), state = excluded.state,
    expires_at = excluded.expires_at, auto_renewing = excluded.auto_renewing,
    linked_purchase_token = coalesce(excluded.linked_purchase_token, p.linked_purchase_token),
    order_id = coalesce(excluded.order_id, p.order_id), acknowledged = p.acknowledged or excluded.acknowledged,
    test_purchase = excluded.test_purchase, updated_at = now();

  -- An upgrade, downgrade or resubscription replaces the old token: it no longer gives Premium.
  if p_linked_token is not null and p_linked_token <> p_token then
    update private.play_purchases set state = 'replaced', updated_at = now()
     where purchase_token = p_linked_token and user_id = p_user;
  end if;

  return private.entitlement_refresh(p_user);
end $$;
revoke all on function public.billing_apply_play(uuid, text, text, text, text, timestamptz, boolean, text, text, boolean, boolean) from public, anon, authenticated;
grant execute on function public.billing_apply_play(uuid, text, text, text, text, timestamptz, boolean, text, text, boolean, boolean) to service_role;

-- Who owns a token (for Real-time Developer Notifications, which only carry the token).
create or replace function public.billing_token_owner(p_token text) returns uuid
language sql stable security definer set search_path = private as $$
  select user_id from private.play_purchases where purchase_token = p_token
$$;
revoke all on function public.billing_token_owner(text) from public, anon, authenticated;
grant execute on function public.billing_token_owner(text) to service_role;

-- Mark a token acknowledged (the Edge Function acknowledges with Google after verifying).
create or replace function public.billing_mark_acknowledged(p_token text) returns void
language sql security definer set search_path = private as $$
  update private.play_purchases set acknowledged = true, updated_at = now() where purchase_token = p_token
$$;
revoke all on function public.billing_mark_acknowledged(text) from public, anon, authenticated;
grant execute on function public.billing_mark_acknowledged(text) to service_role;

-- Is the signed-in user Premium right now? Expiry is checked against the clock, so Premium ends on
-- time even if a notification is late. Not used by anything that awards XP or ranks people.
create or replace function public.premium_active() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select premium and (expires_at is null or expires_at > now()) from public.entitlements where user_id = auth.uid()), false)
$$;
revoke all on function public.premium_active() from public, anon;
grant execute on function public.premium_active() to authenticated, service_role;
