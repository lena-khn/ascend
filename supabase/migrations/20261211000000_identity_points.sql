-- Two identities, one account, and ASCEND Points.
--
-- 1. Social picture: everyone chooses what represents them in Community — their uploaded photo or
--    their ASCEND character (`avatar_mode`). The photo (avatar_path, private bucket) and the
--    character look (`look`) are stored separately; changing one never touches the other.
-- 2. `look`: the character cosmetics a person shows publicly (character, aura, backdrop, frame,
--    title, animation). Written only through set_look(), which checks the person owns every item.
-- 3. ASCEND Points: a spendable balance for cosmetics. It is NOT a second XP and it is never stored
--    as a number someone could edit: it is derived from server-verified progress (verified XP, levels
--    reached, challenge badges) minus what was spent. Farming is limited by the same rules as XP
--    (300 XP/day cap, one award per ref). Private recovery XP (Quit Counter) never earns points.
-- 4. Shop: prices live in the database (shop_items), purchases in cosmetic_purchases (one row per
--    item, so a duplicate purchase is impossible), and shop_buy() refuses anything that would take
--    the balance below zero. Premium items are a subscription benefit: usable while Premium is
--    active, never sold for points, and never removed from what you bought with points.

-- =================================================================================================
-- Social picture choice and public look
-- =================================================================================================
alter table public.profiles add column if not exists avatar_mode text not null default 'character';
alter table public.profiles drop constraint if exists profiles_avatar_mode_check;
alter table public.profiles add constraint profiles_avatar_mode_check check (avatar_mode in ('photo', 'character'));
-- People who already uploaded a photo keep seeing it as their picture.
update public.profiles set avatar_mode = 'photo' where avatar_path is not null and avatar_mode = 'character';

alter table public.profiles add column if not exists look jsonb not null default '{}'::jsonb;
alter table public.profiles drop constraint if exists profiles_look_check;
alter table public.profiles add constraint profiles_look_check check (jsonb_typeof(look) = 'object' and length(look::text) <= 600);
grant select (avatar_mode, look) on public.profiles to authenticated;

create or replace function public.set_avatar_mode(p_mode text) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_mode not in ('photo', 'character') then raise exception 'bad mode'; end if;
  update profiles set avatar_mode = p_mode where id = auth.uid();
end $$;
revoke all on function public.set_avatar_mode(text) from public, anon;
grant execute on function public.set_avatar_mode(text) to authenticated;

-- Profile pictures: tighter bucket limits (the app uploads ~50–150 KB JPEGs, 512 px and 160 px).
do $$ begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    update storage.buckets set file_size_limit = 1048576, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'] where id = 'avatars';
  end if;
end $$;

-- =================================================================================================
-- Shop catalog (mirrors src/data/cosmetics.ts; tests/db/points.test.mjs checks they match)
-- =================================================================================================
create table if not exists public.shop_items (
  id text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  kind text not null check (kind in ('character', 'effect', 'background', 'frame', 'title', 'animation')),
  name text not null,
  unlock text not null check (unlock in ('starter', 'points', 'premium', 'progress')),
  price int not null default 0 check (price >= 0 and price <= 100000),
  active boolean not null default true,
  check ((unlock = 'points') = (price > 0))
);
alter table public.shop_items enable row level security;
drop policy if exists "shop: read" on public.shop_items;
create policy "shop: read" on public.shop_items for select to authenticated using (true);
revoke insert, update, delete on public.shop_items from authenticated, anon;
grant select on public.shop_items to authenticated;

insert into public.shop_items (id, kind, name, unlock, price) values
  ('char-kael', 'character', 'Kael', 'starter', 0),
  -- progress-earned (level, rank, bosses, achievements; checked on the device, as before)
  ('frame-plain', 'frame', 'Steel', 'starter', 0), ('frame-blue', 'frame', 'White', 'progress', 0), ('frame-sky', 'frame', 'Silver Edge', 'progress', 0),
  ('frame-ice', 'frame', 'Champagne', 'progress', 0), ('frame-bar', 'frame', 'Bar Guardian', 'progress', 0), ('frame-white', 'frame', 'Legend Gold', 'progress', 0),
  ('bg-night', 'background', 'Night', 'starter', 0), ('bg-deep', 'background', 'Mist', 'progress', 0), ('bg-storm', 'background', 'Stone', 'progress', 0),
  ('bg-dawn', 'background', 'Dawn Ridge', 'progress', 0), ('bg-summit', 'background', 'Summit', 'progress', 0),
  ('fx-none', 'effect', 'None', 'starter', 0), ('fx-glow', 'effect', 'Soft Glow', 'progress', 0), ('fx-aura', 'effect', 'Aura', 'progress', 0), ('fx-blaze', 'effect', 'White Blaze', 'progress', 0),
  ('t-initiate', 'title', 'The Initiate', 'starter', 0), ('t-riser', 'title', 'The Riser', 'progress', 0), ('t-unbroken', 'title', 'The Unbroken', 'progress', 0),
  ('t-scholar', 'title', 'The Scholar', 'progress', 0), ('t-iron', 'title', 'Iron Body', 'progress', 0), ('t-falcon', 'title', 'The Falcon', 'progress', 0),
  ('anim-breath', 'animation', 'Calm Breath', 'starter', 0),
  -- ASCEND Points
  ('fx-frost', 'effect', 'Frost', 'points', 250), ('fx-ember', 'effect', 'Ember', 'points', 350), ('fx-verdant', 'effect', 'Verdant', 'points', 450), ('fx-dusk', 'effect', 'Dusk', 'points', 600),
  ('bg-harbor', 'background', 'Harbor Night', 'points', 200), ('bg-ember', 'background', 'Ashen Ember', 'points', 400), ('bg-pine', 'background', 'Pine Hollow', 'points', 400),
  ('frame-cobalt', 'frame', 'Cobalt', 'points', 150), ('frame-jade', 'frame', 'Jade', 'points', 300), ('frame-rose', 'frame', 'Rose Steel', 'points', 300),
  ('t-wayfinder', 'title', 'The Wayfinder', 'points', 150), ('t-steadfast', 'title', 'The Steadfast', 'points', 300), ('t-ascendant', 'title', 'The Ascendant', 'points', 800),
  ('anim-pulse', 'animation', 'Aura Pulse', 'points', 500),
  -- Premium (while subscribed)
  ('fx-moonlit', 'effect', 'Moonlit', 'premium', 0), ('fx-eclipse', 'effect', 'Eclipse Gold', 'premium', 0),
  ('bg-royal', 'background', 'Royal Night', 'premium', 0), ('frame-moonstone', 'frame', 'Moonstone', 'premium', 0),
  ('t-sovereign', 'title', 'Sovereign', 'premium', 0), ('anim-sweep', 'animation', 'Light Sweep', 'premium', 0)
on conflict (id) do update set kind = excluded.kind, name = excluded.name, unlock = excluded.unlock, price = excluded.price, active = true;

create table if not exists public.cosmetic_purchases (
  user_id uuid not null references auth.users on delete cascade,
  item_id text not null references public.shop_items on delete restrict,
  price int not null check (price > 0),
  created_at timestamptz not null default now(),
  primary key (user_id, item_id)
);
alter table public.cosmetic_purchases enable row level security;
drop policy if exists "purchases: own" on public.cosmetic_purchases;
create policy "purchases: own" on public.cosmetic_purchases for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.cosmetic_purchases from authenticated, anon;
grant select on public.cosmetic_purchases to authenticated;

-- =================================================================================================
-- Points
-- =================================================================================================
-- Level from total XP, exactly as src/lib/xp.ts (level L needs 50·L·(L−1) XP).
create or replace function public.level_from_xp(p_xp bigint) returns int language plpgsql immutable as $$
declare l int := greatest(1, floor((1 + sqrt(1 + 4 * greatest(p_xp, 0) / 50.0)) / 2)::int);
begin
  while 50::bigint * (l + 1) * l <= p_xp loop l := l + 1; end loop;
  while l > 1 and 50::bigint * l * (l - 1) > p_xp loop l := l - 1; end loop;
  return l;
end $$;

-- Earning rules (shown in the app): 1 point per 10 verified XP, 20 per level reached, 40 per
-- challenge badge. Verified XP already carries the daily cap and one-award-per-ref rules.
create or replace function private.points_earned(p_user uuid) returns table (xp_points int, level_points int, badge_points int)
language sql stable security definer set search_path = public as $$
  with x as (select coalesce(sum(amount), 0)::bigint as xp from xp_events where user_id = p_user)
  select (x.xp / 10)::int, ((level_from_xp(x.xp) - 1) * 20)::int, (40 * (select count(*) from event_badges b where b.user_id = p_user))::int from x
$$;
revoke all on function private.points_earned(uuid) from public, anon, authenticated;

create or replace function public.points_status() returns table (earned int, spent int, balance int, xp_points int, level_points int, badge_points int, premium boolean)
language plpgsql stable security definer set search_path = public as $$
declare e record; s int;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into e from private.points_earned(auth.uid());
  select coalesce(sum(price), 0)::int into s from cosmetic_purchases where user_id = auth.uid();
  return query select e.xp_points + e.level_points + e.badge_points, s, greatest(0, e.xp_points + e.level_points + e.badge_points - s), e.xp_points, e.level_points, e.badge_points, premium_active();
end $$;
revoke all on function public.points_status() from public, anon;
grant execute on function public.points_status() to authenticated;

-- Buy one item with points. Serialised per person, so two taps (or two phones) can't double-spend.
create or replace function public.shop_buy(p_item text) returns int language plpgsql security definer set search_path = public as $$
declare it shop_items; e record; s int; bal int;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  perform pg_advisory_xact_lock(hashtext('shop:' || auth.uid()::text));
  select * into it from shop_items where id = p_item and active;
  if not found then raise exception 'That item isn’t available.'; end if;
  if it.unlock = 'premium' then raise exception 'This is a Premium item — it can’t be bought with points.'; end if;
  if it.unlock <> 'points' then raise exception 'This item is earned through progress, not bought.'; end if;
  if exists (select 1 from cosmetic_purchases where user_id = auth.uid() and item_id = p_item) then raise exception 'You already own this.'; end if;
  select * into e from private.points_earned(auth.uid());
  select coalesce(sum(price), 0)::int into s from cosmetic_purchases where user_id = auth.uid();
  bal := e.xp_points + e.level_points + e.badge_points - s;
  if bal < it.price then raise exception 'Not enough points yet: % more needed.', it.price - greatest(bal, 0); end if;
  insert into cosmetic_purchases (user_id, item_id, price) values (auth.uid(), p_item, it.price);
  return bal - it.price;
end $$;
revoke all on function public.shop_buy(text) from public, anon;
grant execute on function public.shop_buy(text) to authenticated;

-- Show a look publicly. Point items must be owned, Premium items need active Premium; starter and
-- progress items are accepted (progress is tracked on the device, like the crest).
create or replace function public.set_look(p_look jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare k text; v text; it shop_items; clean jsonb := '{}'::jsonb; prem boolean := premium_active();
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_look is null or jsonb_typeof(p_look) <> 'object' then raise exception 'bad look'; end if;
  for k, v in select key, value #>> '{}' from jsonb_each(p_look) loop
    if k not in ('character', 'effect', 'background', 'frame', 'title', 'animation') then raise exception 'bad slot %', k; end if;
    select * into it from shop_items where id = v and active;
    if not found or it.kind <> k then raise exception 'unknown item %', v; end if;
    if it.unlock = 'points' and not exists (select 1 from cosmetic_purchases where user_id = auth.uid() and item_id = v) then raise exception 'You don’t own %.', it.name; end if;
    if it.unlock = 'premium' and not prem then raise exception '% is a Premium item.', it.name; end if;
    clean := clean || jsonb_build_object(k, v);
  end loop;
  update profiles set look = clean where id = auth.uid();
  return clean;
end $$;
revoke all on function public.set_look(jsonb) from public, anon;
grant execute on function public.set_look(jsonb) to authenticated;

-- One batched lookup for every avatar on a screen, so a person looks the same everywhere: which
-- picture they chose, the photo path (only where their profile is visible to you) and their public
-- look. Premium items are dropped from the look once that person's Premium has ended.
create or replace function public.avatar_info(p_ids uuid[]) returns table (id uuid, avatar_mode text, avatar_path text, look jsonb)
language sql stable security definer set search_path = public as $$
  select p.id, p.avatar_mode,
    case when can_see_profile(p.id) then p.avatar_path end,
    case when can_see_profile(p.id) then coalesce((
      select jsonb_object_agg(l.key, l.value) from jsonb_each(p.look) l
      where not exists (select 1 from shop_items s where s.id = l.value #>> '{}' and s.unlock = 'premium')
         or exists (select 1 from entitlements en where en.user_id = p.id and en.premium and (en.expires_at is null or en.expires_at > now()))
    ), '{}'::jsonb) else '{}'::jsonb end
  from profiles p where p.id = any(p_ids[1:200])
$$;
revoke all on function public.avatar_info(uuid[]) from public, anon;
grant execute on function public.avatar_info(uuid[]) to authenticated;
