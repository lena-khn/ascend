-- Community redesign (Instagram-style Home / Discover / Create / Messages / Profile) and warmer groups.
-- Additive only: no existing table, column or row is changed or removed.
--
--   * Saved posts (bookmarks): private to the person who saved them.
--   * Comment previews on feed posts, a person's posts for their profile grid, profile stats.
--   * Group chat messages can be an introduction, a shared win, a cheer or an announcement
--     (announcements: group owners/admins, or ASCEND moderators in the official groups).
--   * Group overview: newest members, latest announcement, intros and wins.
--   * "Who can @mention me": everyone, friends or nobody.

-- ---- Saved posts --------------------------------------------------------------------------------
create table if not exists public.activity_saves (
  user_id uuid not null references auth.users on delete cascade,
  activity_id bigint not null references public.activity on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, activity_id)
);
create index if not exists activity_saves_recent_idx on public.activity_saves (user_id, created_at desc);
alter table public.activity_saves enable row level security;
drop policy if exists "see my saves" on public.activity_saves;
create policy "see my saves" on public.activity_saves for select using (auth.uid() = user_id);
drop policy if exists "unsave" on public.activity_saves;
create policy "unsave" on public.activity_saves for delete using (auth.uid() = user_id);
revoke insert, update on public.activity_saves from authenticated, anon;

-- Save or unsave a post you can see. Returns the new state.
create or replace function public.post_save(p_id bigint, p_on boolean) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_on then
    if not can_see_activity(p_id) then raise exception 'not allowed'; end if;
    if (select count(*) from activity_saves where user_id = auth.uid()) >= 2000 then raise exception 'You have saved a lot of posts. Remove some first.'; end if;
    insert into activity_saves (user_id, activity_id) values (auth.uid(), p_id) on conflict do nothing;
    return true;
  end if;
  delete from activity_saves where user_id = auth.uid() and activity_id = p_id;
  return false;
end $$;

-- ---- Posts by id (same shape as feed()) ----------------------------------------------------------
-- Shared projection for profile grids and saved posts. Only posts the viewer may see are returned.
create or replace function public.posts_by_ids(p_ids bigint[])
returns table (id bigint, user_id uuid, name text, username text, crest jsonb, kind text, body text, data jsonb, media text[], visibility text, shared_from bigint,
  shared_body text, shared_name text, created_at timestamptz, reactions jsonb, my_reaction text, comments int, score double precision)
language sql stable security definer set search_path = public as $$
  select a.id, a.user_id, p.name, p.username, case when p.share_stats or p.id = auth.uid() then p.crest else '{}'::jsonb end, a.kind, a.body, a.data, a.media, a.visibility, a.shared_from,
    case when a.shared_from is not null and can_see_activity(a.shared_from) then (select o.body from activity o where o.id = a.shared_from) end,
    case when a.shared_from is not null and can_see_activity(a.shared_from) then (select op.name from activity o join profiles op on op.id = o.user_id where o.id = a.shared_from) end,
    a.created_at,
    coalesce((select jsonb_object_agg(t.emoji, t.n) from (select x.emoji, count(*) as n from activity_reactions x where x.activity_id = a.id group by x.emoji) t), '{}'::jsonb),
    (select x.emoji from activity_reactions x where x.activity_id = a.id and x.user_id = auth.uid()),
    (select count(*) from activity_comments c where c.activity_id = a.id and not c.hidden)::int,
    0::double precision
  from activity a join profiles p on p.id = a.user_id
  where auth.uid() is not null and a.id = any(coalesce(p_ids, '{}')) and can_see_activity(a.id)
  order by a.created_at desc
$$;

-- A person's posts, newest first (their profile grid). Private posts only for the author.
create or replace function public.user_posts(p_user uuid, p_before timestamptz default null, p_limit int default 30)
returns table (id bigint, user_id uuid, name text, username text, crest jsonb, kind text, body text, data jsonb, media text[], visibility text, shared_from bigint,
  shared_body text, shared_name text, created_at timestamptz, reactions jsonb, my_reaction text, comments int, score double precision) language sql stable security definer set search_path = public as $$
  select * from posts_by_ids(array(
    select a.id from activity a
    where a.user_id = p_user and (p_before is null or a.created_at < p_before) and can_see_activity(a.id)
    order by a.created_at desc limit least(greatest(p_limit, 1), 60)))
$$;

-- My saved posts, most recently saved first (posts that became invisible to me drop out).
create or replace function public.saved_posts(p_limit int default 60)
returns table (id bigint, user_id uuid, name text, username text, crest jsonb, kind text, body text, data jsonb, media text[], visibility text, shared_from bigint,
  shared_body text, shared_name text, created_at timestamptz, reactions jsonb, my_reaction text, comments int, score double precision) language sql stable security definer set search_path = public as $$
  select * from posts_by_ids(array(
    select s.activity_id from activity_saves s where s.user_id = auth.uid() order by s.created_at desc limit least(greatest(p_limit, 1), 200)))
$$;

-- For a page of feed posts: whether I saved each one, and the newest two visible top-level comments.
create or replace function public.feed_extras(p_ids bigint[])
returns table (id bigint, saved boolean, previews jsonb)
language sql stable security definer set search_path = public as $$
  select a.id,
    exists (select 1 from activity_saves s where s.user_id = auth.uid() and s.activity_id = a.id),
    coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'user_id', t.user_id, 'name', t.name, 'body', t.body) order by t.created_at) from (
      select c.id, c.user_id, p.name, c.body, c.created_at from activity_comments c join profiles p on p.id = c.user_id
      where c.activity_id = a.id and c.parent_id is null and (not c.hidden or c.user_id = auth.uid()) and not is_blocked(auth.uid(), c.user_id)
      order by c.created_at desc limit 2) t), '[]'::jsonb)
  from activity a
  where auth.uid() is not null and a.id = any(coalesce(p_ids, '{}')) and cardinality(p_ids) <= 60 and can_see_activity(a.id)
$$;

-- Counts for a profile header. Hidden (nulls) for a private profile unless it's you or a friend.
create or replace function public.profile_stats(p_user uuid)
returns table (posts int, followers int, following int, friends int)
language sql stable security definer set search_path = public as $$
  select
    (select count(*)::int from activity a where a.user_id = p_user and can_see_activity(a.id)),
    (select count(*)::int from follows f where f.followee = p_user),
    (select count(*)::int from follows f where f.follower = p_user),
    (select count(*)::int from friendships fr where fr.status = 'accepted' and (fr.user_a = p_user or fr.user_b = p_user))
  from profiles p
  where auth.uid() is not null and p.id = p_user and not is_blocked(auth.uid(), p_user)
    and (p_user = auth.uid() or not p.private_profile or is_friend(auth.uid(), p_user))
$$;

-- The progress label a person attaches in Create ("Level 12 · Adept") is shown to others: keep it short
-- and run it through the same spam checks as the caption.
create or replace function public.trg_activity_context() returns trigger language plpgsql security definer set search_path = public as $$
declare c jsonb := new.data -> 'context';
begin
  if c is null then return new; end if;
  if jsonb_typeof(c) <> 'object' or coalesce(c ->> 'type', '') not in ('level', 'achievement', 'challenge', 'mission', 'streak', 'rank')
     or length(coalesce(c ->> 'label', '')) not between 1 and 80 or length(coalesce(c ->> 'ref', '')) > 64 then
    raise exception 'That progress label can’t be shared.';
  end if;
  perform guard_public_post(c ->> 'label');
  return new;
end $$;
drop trigger if exists activity_context on public.activity;
create trigger activity_context before insert on public.activity for each row execute function public.trg_activity_context();

-- ---- Group messages: intro, win, cheer, announcement ---------------------------------------------
alter table public.community_messages add column if not exists kind text not null default 'text';
alter table public.community_messages drop constraint if exists community_messages_kind_check;
alter table public.community_messages add constraint community_messages_kind_check check (kind in ('text', 'intro', 'win', 'cheer', 'announcement'));
alter table public.community_messages add column if not exists data jsonb not null default '{}'::jsonb;
alter table public.community_messages drop constraint if exists community_messages_data_check;
alter table public.community_messages add constraint community_messages_data_check check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 2048);
grant insert (kind, data) on public.community_messages to authenticated;
create index if not exists community_messages_kind_idx on public.community_messages (community_id, kind, created_at desc) where kind <> 'text';

-- Who may post announcements: owners/admins of a member-made group, ASCEND moderators in official groups.
create or replace function public.can_announce(cid text) returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and case
    when cid like 'u-%' then server_rank(server_role(cid, auth.uid())) >= 3 or is_mod(auth.uid())
    when cid like 'guild:%' or cid like 'event:%' then false
    else is_mod(auth.uid()) end
$$;

create or replace function public.trg_room_message_kind() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    new.kind := old.kind; new.data := old.data; -- only the text can be edited
    return new;
  end if;
  if new.kind = 'announcement' and not can_announce(new.community_id) then
    raise exception 'Only group admins can post announcements.';
  end if;
  if new.kind = 'intro' and exists (select 1 from community_messages m where m.community_id = new.community_id and m.user_id = new.user_id and m.kind = 'intro' and m.created_at > now() - interval '1 day') then
    raise exception 'You already introduced yourself here today.';
  end if;
  return new;
end $$;
drop trigger if exists room_message_kind on public.community_messages;
create trigger room_message_kind before insert or update on public.community_messages for each row execute function public.trg_room_message_kind();

-- Overview of a group for its welcome page. Everything respects who can read the room.
create or replace function public.room_overview(cid text)
returns table (members int, new_this_week int, newcomers jsonb, my_joined_at timestamptz, can_announce boolean, announcement jsonb)
language sql stable security definer set search_path = public as $$
  select
    (select count(*)::int from server_members m where m.server_id = cid),
    (select count(*)::int from server_members m where m.server_id = cid and m.joined_at > now() - interval '7 days'),
    coalesce((select jsonb_agg(jsonb_build_object('user_id', t.user_id, 'name', t.name, 'joined_at', t.joined_at) order by t.joined_at desc) from (
      select m.user_id, p.name, m.joined_at from server_members m join profiles p on p.id = m.user_id
      where m.server_id = cid and not p.private_profile and not is_blocked(auth.uid(), m.user_id)
      order by m.joined_at desc limit 12) t), '[]'::jsonb),
    (select m.joined_at from server_members m where m.server_id = cid and m.user_id = auth.uid()),
    can_announce(cid),
    (select jsonb_build_object('id', c.id, 'user_id', c.user_id, 'name', p.name, 'body', c.body, 'created_at', c.created_at)
       from community_messages c join profiles p on p.id = c.user_id
       where c.community_id = cid and c.kind = 'announcement' and not c.hidden order by c.created_at desc limit 1)
  where auth.uid() is not null and can_use_room(cid)
$$;

-- ---- Who can @mention me --------------------------------------------------------------------------
alter table public.profiles add column if not exists mention_policy text not null default 'everyone';
alter table public.profiles drop constraint if exists profiles_mention_policy_check;
alter table public.profiles add constraint profiles_mention_policy_check check (mention_policy in ('everyone', 'friends', 'nobody'));
grant select (mention_policy), insert (mention_policy), update (mention_policy) on public.profiles to authenticated;

create or replace function public.trg_room_message_notify() returns trigger language plpgsql security definer set search_path = public as $$
declare u record; parent uuid;
begin
  for u in select distinct p.id, p.mention_policy from profiles p
    where p.username is not null and p.username = any(array(select lower(m[1]) from regexp_matches(new.body, '@([A-Za-z0-9_]{3,20})', 'g') as m)) limit 5 loop
    continue when u.id = new.user_id or is_blocked(u.id, new.user_id);
    continue when u.mention_policy = 'nobody' or (u.mention_policy = 'friends' and not is_friend(u.id, new.user_id));
    perform notify(u.id, 'mention', new.user_id, jsonb_build_object('ref', new.id, 'room', new.community_id, 'channel', new.channel));
  end loop;
  if new.reply_to is not null then
    select user_id into parent from community_messages where id = new.reply_to;
    if parent is distinct from new.user_id then
      perform notify(parent, 'reply', new.user_id, jsonb_build_object('ref', new.id, 'room', new.community_id, 'channel', new.channel));
    end if;
  end if;
  return new;
end $$;

-- ---- Grants -----------------------------------------------------------------------------------------
revoke all on function public.post_save(bigint, boolean) from public, anon;
revoke all on function public.posts_by_ids(bigint[]) from public, anon;
revoke all on function public.user_posts(uuid, timestamptz, int) from public, anon;
revoke all on function public.saved_posts(int) from public, anon;
revoke all on function public.feed_extras(bigint[]) from public, anon;
revoke all on function public.profile_stats(uuid) from public, anon;
revoke all on function public.can_announce(text) from public, anon;
revoke all on function public.room_overview(text) from public, anon;
grant execute on function public.post_save(bigint, boolean) to authenticated;
grant execute on function public.posts_by_ids(bigint[]) to authenticated;
grant execute on function public.user_posts(uuid, timestamptz, int) to authenticated;
grant execute on function public.saved_posts(int) to authenticated;
grant execute on function public.feed_extras(bigint[]) to authenticated;
grant execute on function public.profile_stats(uuid) to authenticated;
grant execute on function public.can_announce(text) to authenticated;
grant execute on function public.room_overview(text) to authenticated;
