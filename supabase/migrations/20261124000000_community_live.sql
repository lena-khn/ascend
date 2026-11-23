-- Live, secure community (v2).
--
--   * End-to-end encrypted direct and group messages: the server stores public device keys and
--     opaque ciphertext envelopes only (see src/lib/e2ee-core.ts and SECURITY.md).
--   * Group chats with owner/admin/member roles, pins, safe membership changes. New members cannot
--     read messages sent before they joined; removed members stop receiving message keys.
--   * Delivered/read receipts and online status that respect each person's privacy switches.
--   * In-app notifications with per-kind preferences, dedupe and a daily cap.
--   * Moderation: reports (with voluntary plaintext for encrypted chats), auto-hide pending review,
--     restrictions, appeals, moderator and admin roles. Moderators cannot read private messages.
--   * Abuse prevention: rate limits, duplicate detection, link limits for brand-new accounts.
--   * Private storage buckets for encrypted chat files and post photos.
--   * Realtime authorization for private broadcast/presence topics (typing, online members).
--   * Challenges: progress tracking, completion badges, invites, discussion rooms.

-- =================================================================================================
-- Profiles: privacy switches, interests, roles. Column privileges keep private fields private.
-- =================================================================================================
alter table public.profiles
  add column if not exists show_online boolean not null default true,
  add column if not exists read_receipts boolean not null default true,
  add column if not exists typing_indicators boolean not null default true,
  add column if not exists interests text[] not null default '{}',
  add column if not exists notify_prefs jsonb not null default '{}'::jsonb,
  add column if not exists role text not null default 'member';
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('member', 'moderator', 'admin'));
alter table public.profiles drop constraint if exists profiles_interests_check;
alter table public.profiles add constraint profiles_interests_check check (cardinality(interests) <= 12);

-- Others may read the public card columns only. last_active, notify_prefs and the privacy switches
-- are read through functions that apply each person's settings. role can never be self-assigned.
revoke select, insert, update on public.profiles from authenticated, anon;
grant select (id, name, username, country, bio, crest, private_profile, share_stats, role, created_at) on public.profiles to authenticated;
grant insert (id, name, private_profile, crest, username, country, bio, share_stats, dm_policy, show_online, read_receipts, typing_indicators, interests, notify_prefs)
  on public.profiles to authenticated;
grant update (name, private_profile, crest, username, country, bio, share_stats, dm_policy, show_online, read_receipts, typing_indicators, interests, notify_prefs)
  on public.profiles to authenticated;

create or replace function public.is_mod(uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = uid and role in ('moderator', 'admin'))
$$;

-- The signed-in person's own full settings.
create or replace function public.my_profile() returns table (id uuid, name text, username text, country text, bio text, private_profile boolean, share_stats boolean,
  dm_policy text, show_online boolean, read_receipts boolean, typing_indicators boolean, interests text[], notify_prefs jsonb, role text)
language sql stable security definer set search_path = public as $$
  select id, name, username, country, bio, private_profile, share_stats, dm_policy, show_online, read_receipts, typing_indicators, interests, notify_prefs, role
  from profiles where id = auth.uid()
$$;

-- Presence heartbeat (called every minute while the app is open). Writes at most every 30 s.
create or replace function public.heartbeat() returns void language sql security definer set search_path = public as $$
  update profiles set last_active = now() where id = auth.uid() and (last_active is null or last_active < now() - interval '30 seconds')
$$;

-- last_active as seen by the caller: hidden when the person turned online status off.
create or replace function public.visible_last_active(uid uuid) returns timestamptz language sql stable security definer set search_path = public as $$
  select case when p.id = auth.uid() or p.show_online then p.last_active else null end from profiles p where p.id = uid
$$;

-- =================================================================================================
-- Restrictions (moderation) and rate limits
-- =================================================================================================
create table if not exists public.restrictions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('mute', 'suspend')), -- mute: no public posting; suspend: no social actions
  reason text not null check (length(reason) between 3 and 500),
  until timestamptz,                                      -- null = until lifted
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  lifted_at timestamptz
);
alter table public.restrictions enable row level security;
create policy "see my restrictions" on public.restrictions for select using (auth.uid() = user_id or public.is_mod(auth.uid()));

create or replace function public.is_restricted(uid uuid, kinds text[] default array['mute', 'suspend']) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from restrictions r where r.user_id = uid and r.kind = any(kinds) and r.lifted_at is null and (r.until is null or r.until > now()))
$$;

create or replace function public.account_age(uid uuid) returns interval language sql stable security definer set search_path = public as $$
  select now() - coalesce((select created_at from profiles where id = uid), now())
$$;

-- Generic guard used by insert triggers on public content.
create or replace function public.guard_public_post(body text, kinds text[] default array['mute', 'suspend']) returns void language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if; -- service role / definer inserts
  if is_restricted(auth.uid(), kinds) then raise exception 'Your account is restricted from posting right now. See Settings → Safety for details and appeals.'; end if;
  if body ~* '(https?://|www\.)' and account_age(auth.uid()) < interval '24 hours' then
    raise exception 'New accounts can post links after their first day.';
  end if;
end $$;

-- =================================================================================================
-- Notifications
-- =================================================================================================
create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('friend_request', 'friend_accept', 'guild_invite', 'guild_request', 'comment', 'reply', 'reaction', 'mention',
    'group_added', 'challenge_invite', 'challenge_complete', 'moderation', 'appeal', 'follow')),
  actor_id uuid references auth.users on delete cascade,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
create policy "see my notifications" on public.notifications for select using (auth.uid() = user_id);
create policy "clear my notifications" on public.notifications for delete using (auth.uid() = user_id);
revoke insert, update on public.notifications from authenticated, anon;

-- Internal: create a notification if the person wants this kind, nobody is blocked, it is not a
-- duplicate from the last 10 minutes, and the person got fewer than 200 today.
create or replace function public.notify(p_user uuid, p_kind text, p_actor uuid, p_data jsonb default '{}'::jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare prefs jsonb; defaults jsonb := '{"reaction": false, "follow": false}'::jsonb;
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

create or replace function public.notifications_mark_read(p_ids bigint[] default null) returns void language sql security definer set search_path = public as $$
  update notifications set read_at = now() where user_id = auth.uid() and read_at is null and (p_ids is null or id = any(p_ids))
$$;

create or replace function public.my_notifications(p_limit int default 50) returns table (id bigint, kind text, actor_id uuid, actor_name text, data jsonb, created_at timestamptz, read_at timestamptz)
language sql stable security definer set search_path = public as $$
  select n.id, n.kind, n.actor_id, p.name, n.data, n.created_at, n.read_at
  from notifications n left join profiles p on p.id = n.actor_id
  where n.user_id = auth.uid() and (n.actor_id is null or not is_blocked(auth.uid(), n.actor_id))
  order by n.created_at desc limit least(p_limit, 200)
$$;

-- Friend requests / accepts.
create or replace function public.trg_friendship_notify() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    perform notify(case when new.requested_by = new.user_a then new.user_b else new.user_a end, 'friend_request', new.requested_by, jsonb_build_object('ref', new.requested_by));
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'accepted' then
    perform notify(new.requested_by, 'friend_accept', case when new.requested_by = new.user_a then new.user_b else new.user_a end, '{}'::jsonb);
  end if;
  return new;
end $$;
drop trigger if exists friendship_notify on public.friendships;
create trigger friendship_notify after insert or update on public.friendships for each row execute function public.trg_friendship_notify();

-- Friend requests are a social action: suspended accounts can't send them.
create or replace function public.friend_request(target uuid) returns text language plpgsql security definer set search_path = public as $$
declare a uuid := least(auth.uid(), target); b uuid := greatest(auth.uid(), target); f friendships;
begin
  if auth.uid() is null or target = auth.uid() then raise exception 'not allowed'; end if;
  if is_blocked(auth.uid(), target) then raise exception 'not allowed'; end if;
  if is_restricted(auth.uid(), array['suspend']) then raise exception 'Your account is restricted right now.'; end if;
  select * into f from friendships where user_a = a and user_b = b;
  if f.status = 'accepted' then return 'friends'; end if;
  if f.status = 'pending' and f.requested_by <> auth.uid() then
    update friendships set status = 'accepted' where user_a = a and user_b = b; return 'friends';
  end if;
  if (select count(*) from friendships where requested_by = auth.uid() and status = 'pending' and created_at > now() - interval '1 day') >= 30 then raise exception 'too many requests today'; end if;
  insert into friendships (user_a, user_b, requested_by) values (a, b, auth.uid()) on conflict do nothing;
  return 'requested';
end $$;

-- Remove a friend (or cancel a request) without blocking.
create or replace function public.friend_remove(other uuid) returns void language sql security definer set search_path = public as $$
  delete from friendships where user_a = least(auth.uid(), other) and user_b = greatest(auth.uid(), other)
$$;

create or replace function public.unblock_player(target uuid) returns void language sql security definer set search_path = public as $$
  delete from blocks where user_id = auth.uid() and blocked_id = target
$$;

create or replace function public.my_blocks() returns table (id uuid, name text) language sql stable security definer set search_path = public as $$
  select b.blocked_id, p.name from blocks b left join profiles p on p.id = b.blocked_id where b.user_id = auth.uid()
$$;

create or replace function public.trg_follow_notify() returns trigger language plpgsql security definer set search_path = public as $$
begin perform notify(new.followee, 'follow', new.follower, jsonb_build_object('ref', new.follower)); return new; end $$;
drop trigger if exists follow_notify on public.follows;
create trigger follow_notify after insert on public.follows for each row execute function public.trg_follow_notify();

-- Guild invites (rate limited) and join requests for invite-only guilds.
create or replace function public.guild_invite(target uuid) returns void language plpgsql security definer set search_path = public as $$
declare g uuid := guild_of(auth.uid());
begin
  if g is null or is_blocked(auth.uid(), target) then raise exception 'not allowed'; end if;
  if is_restricted(auth.uid(), array['suspend']) then raise exception 'Your account is restricted right now.'; end if;
  if (select count(*) from guild_invites where invited_by = auth.uid() and created_at > now() - interval '1 day') >= 30 then raise exception 'too many invites today'; end if;
  insert into guild_invites (guild_id, user_id, invited_by) values (g, target, auth.uid()) on conflict do nothing;
  perform notify(target, 'guild_invite', auth.uid(), jsonb_build_object('ref', g, 'guild_id', g, 'guild', (select name from guilds where id = g)));
end $$;

create table if not exists public.guild_requests (
  guild_id uuid not null references public.guilds on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  message text not null default '' check (length(message) <= 200),
  created_at timestamptz not null default now(),
  primary key (guild_id, user_id)
);
alter table public.guild_requests enable row level security;
create policy "see guild requests" on public.guild_requests for select using (
  auth.uid() = user_id or exists (select 1 from public.guild_members m where m.guild_id = guild_requests.guild_id and m.user_id = auth.uid() and m.role in ('leader', 'officer')));
create policy "cancel my request" on public.guild_requests for delete using (auth.uid() = user_id);

create or replace function public.guild_request_join(g uuid, p_message text default '') returns void language plpgsql security definer set search_path = public as $$
declare o record;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if guild_of(auth.uid()) is not null then raise exception 'leave your guild first'; end if;
  if (select count(*) from guild_requests where user_id = auth.uid() and created_at > now() - interval '1 day') >= 10 then raise exception 'too many requests today'; end if;
  insert into guild_requests (guild_id, user_id, message) values (g, auth.uid(), left(coalesce(p_message, ''), 200)) on conflict do nothing;
  for o in select user_id from guild_members where guild_id = g and role in ('leader', 'officer') loop
    perform notify(o.user_id, 'guild_request', auth.uid(), jsonb_build_object('ref', g, 'guild_id', g));
  end loop;
end $$;

create or replace function public.guild_respond_request(g uuid, target uuid, accept boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from guild_members where guild_id = g and user_id = auth.uid() and role in ('leader', 'officer')) then raise exception 'not allowed'; end if;
  if not exists (select 1 from guild_requests where guild_id = g and user_id = target) then raise exception 'no such request'; end if;
  delete from guild_requests where guild_id = g and user_id = target;
  if accept then
    if guild_of(target) is not null then raise exception 'they already joined a guild'; end if;
    if (select count(*) from guild_members where guild_id = g) >= 50 then raise exception 'guild is full'; end if;
    insert into guild_members (guild_id, user_id) values (g, target);
    perform notify(target, 'guild_invite', auth.uid(), jsonb_build_object('ref', g, 'guild_id', g, 'accepted', true));
  end if;
end $$;

create or replace function public.guild_join_requests(g uuid) returns table (user_id uuid, name text, message text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.user_id, p.name, r.message, r.created_at from guild_requests r join profiles p on p.id = r.user_id
  where r.guild_id = g and exists (select 1 from guild_members m where m.guild_id = g and m.user_id = auth.uid() and m.role in ('leader', 'officer'))
  order by r.created_at
$$;

-- =================================================================================================
-- Public chat rooms (servers, guild chats, challenge rooms): replies, edits, reactions, mentions.
-- =================================================================================================
alter table public.community_messages
  add column if not exists reply_to bigint references public.community_messages on delete set null,
  add column if not exists edited_at timestamptz;
create index if not exists community_messages_room_idx on public.community_messages (community_id, channel, created_at desc);

-- Challenge rooms ("event:<id>") are for participants.
create or replace function public.can_use_room(cid text) returns boolean language sql stable security definer set search_path = public as $$
  select case
    when cid like 'guild:%' then guild_of(auth.uid())::text = substr(cid, 7)
    when cid like 'event:%' then exists (select 1 from event_participants e where e.event_id = substr(cid, 7) and e.user_id = auth.uid())
    else lifetime_xp(auth.uid()) >= community_min_xp(cid) end
$$;

revoke insert, update on public.community_messages from authenticated, anon;
grant insert (community_id, channel, user_id, body, reply_to) on public.community_messages to authenticated;
grant update (body) on public.community_messages to authenticated;
create policy "edit own room messages" on public.community_messages for update using (auth.uid() = user_id and not hidden) with check (auth.uid() = user_id);
create policy "delete own room messages" on public.community_messages for delete using (auth.uid() = user_id or public.is_mod(auth.uid()));

create or replace function public.trg_room_message_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if new.body is distinct from old.body then
      new.edited_at := now();
      perform guard_public_post(new.body);
    end if;
    return new;
  end if;
  perform guard_public_post(new.body);
  if (select count(*) from community_messages where user_id = new.user_id and created_at > now() - interval '30 seconds') >= 8 then
    raise exception 'Slow down a little — you are sending messages too fast.';
  end if;
  if exists (select 1 from community_messages where user_id = new.user_id and body = new.body and created_at > now() - interval '2 minutes') then
    raise exception 'You just sent that message.';
  end if;
  if new.reply_to is not null and not exists (select 1 from community_messages r where r.id = new.reply_to and r.community_id = new.community_id) then
    new.reply_to := null;
  end if;
  return new;
end $$;
drop trigger if exists room_message_guard on public.community_messages;
create trigger room_message_guard before insert or update on public.community_messages for each row execute function public.trg_room_message_guard();

-- Mentions (@username) and replies notify people who can see the room.
create or replace function public.trg_room_message_notify() returns trigger language plpgsql security definer set search_path = public as $$
declare u record; parent uuid;
begin
  for u in select distinct p.id from profiles p
    where p.username is not null and p.username = any(array(select lower(m[1]) from regexp_matches(new.body, '@([A-Za-z0-9_]{3,20})', 'g') as m)) limit 5 loop
    perform notify(u.id, 'mention', new.user_id, jsonb_build_object('ref', new.id, 'room', new.community_id, 'channel', new.channel));
  end loop;
  if new.reply_to is not null then
    select user_id into parent from community_messages where id = new.reply_to;
    perform notify(parent, 'reply', new.user_id, jsonb_build_object('ref', new.id, 'room', new.community_id, 'channel', new.channel));
  end if;
  return new;
end $$;
drop trigger if exists room_message_notify on public.community_messages;
create trigger room_message_notify after insert on public.community_messages for each row execute function public.trg_room_message_notify();

create table if not exists public.community_reactions (
  message_id bigint not null references public.community_messages on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  emoji text not null check (emoji in ('fire', 'strong', 'clap', 'heart', 'laugh', 'eyes')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);
alter table public.community_reactions enable row level security;
create policy "see room reactions" on public.community_reactions for select to authenticated using (exists (select 1 from public.community_messages m where m.id = message_id));
create policy "react in rooms" on public.community_reactions for insert with check (auth.uid() = user_id and exists (select 1 from public.community_messages m where m.id = message_id));
create policy "unreact in rooms" on public.community_reactions for delete using (auth.uid() = user_id);

-- Real member counts; "active" only counts people who show their online status.
create or replace function public.server_stats() returns table (server_id text, members int, active int, messages_today int)
language sql stable security definer set search_path = public as $$
  select s.server_id, count(*)::int,
    count(*) filter (where p.show_online and p.last_active > now() - interval '10 minutes')::int,
    (select count(*)::int from community_messages c where c.community_id = s.server_id and c.created_at > now() - interval '1 day' and not c.hidden)
  from server_members s join profiles p on p.id = s.user_id group by s.server_id
$$;

-- Member list of a room (servers: joined members; guilds: guild members), online first.
create or replace function public.room_members(cid text, p_limit int default 100) returns table (user_id uuid, name text, username text, crest jsonb, role text, last_active timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.username, case when p.share_stats then p.crest else '{}'::jsonb end, p.role, visible_last_active(p.id)
  from profiles p
  where can_use_room(cid) and not p.private_profile and not is_blocked(auth.uid(), p.id) and (
    (cid like 'guild:%' and exists (select 1 from guild_members g where g.user_id = p.id and g.guild_id::text = substr(cid, 7))) or
    (cid like 'event:%' and exists (select 1 from event_participants e where e.user_id = p.id and e.event_id = substr(cid, 7))) or
    (cid not like 'guild:%' and cid not like 'event:%' and exists (select 1 from server_members s where s.user_id = p.id and s.server_id = cid)))
  order by visible_last_active(p.id) desc nulls last limit least(p_limit, 500)
$$;

-- =================================================================================================
-- Activity feed: post types, photos, shares, visibility (public / friends / only me), replies.
-- =================================================================================================
alter table public.activity drop constraint if exists activity_kind_check;
alter table public.activity add constraint activity_kind_check check (kind in ('level', 'rank', 'achievement', 'boss', 'missions_done', 'challenge', 'guild', 'post', 'joined',
  'progress', 'question', 'workout', 'learning', 'habit', 'share'));
alter table public.activity drop constraint if exists activity_visibility_check;
alter table public.activity add constraint activity_visibility_check check (visibility in ('public', 'friends', 'private'));
alter table public.activity
  add column if not exists media text[] not null default '{}',
  add column if not exists shared_from bigint references public.activity on delete set null,
  add column if not exists hidden boolean not null default false;
alter table public.activity drop constraint if exists activity_media_check;
alter table public.activity add constraint activity_media_check check (cardinality(media) <= 4);
create index if not exists activity_created_idx on public.activity (created_at desc);
create index if not exists activity_public_recent_idx on public.activity (created_at desc) where visibility = 'public' and not hidden;
create index if not exists activity_user_idx on public.activity (user_id, created_at desc);

alter table public.activity_comments
  add column if not exists parent_id bigint references public.activity_comments on delete cascade,
  add column if not exists hidden boolean not null default false;

create or replace function public.can_see_activity(a bigint) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from activity x join profiles p on p.id = x.user_id where x.id = a
    and (x.user_id = auth.uid() or (not x.hidden and x.visibility <> 'private' and not p.private_profile and not is_blocked(auth.uid(), x.user_id)
      and (x.visibility = 'public' or is_friend(auth.uid(), x.user_id)))))
$$;

drop policy if exists "see comments" on public.activity_comments;
create policy "see comments" on public.activity_comments for select to authenticated using ((not hidden or auth.uid() = user_id) and public.can_see_activity(activity_id) and not public.is_blocked(auth.uid(), user_id));
revoke insert, update on public.activity_comments from authenticated, anon;
grant insert (activity_id, user_id, body, parent_id) on public.activity_comments to authenticated;

create or replace function public.trg_comment_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform guard_public_post(new.body);
  if (select count(*) from activity_comments where user_id = new.user_id and created_at > now() - interval '1 minute') >= 10 then raise exception 'Slow down a little.'; end if;
  if new.parent_id is not null and not exists (select 1 from activity_comments c where c.id = new.parent_id and c.activity_id = new.activity_id) then new.parent_id := null; end if;
  return new;
end $$;
drop trigger if exists comment_guard on public.activity_comments;
create trigger comment_guard before insert on public.activity_comments for each row execute function public.trg_comment_guard();

create or replace function public.trg_comment_notify() returns trigger language plpgsql security definer set search_path = public as $$
declare owner uuid; parent uuid;
begin
  select user_id into owner from activity where id = new.activity_id;
  if new.parent_id is not null then
    select user_id into parent from activity_comments where id = new.parent_id;
    perform notify(parent, 'reply', new.user_id, jsonb_build_object('ref', new.activity_id, 'activity_id', new.activity_id));
  end if;
  if owner is distinct from parent then perform notify(owner, 'comment', new.user_id, jsonb_build_object('ref', new.activity_id, 'activity_id', new.activity_id)); end if;
  return new;
end $$;
drop trigger if exists comment_notify on public.activity_comments;
create trigger comment_notify after insert on public.activity_comments for each row execute function public.trg_comment_notify();

create or replace function public.trg_reaction_notify() returns trigger language plpgsql security definer set search_path = public as $$
begin perform notify((select user_id from activity where id = new.activity_id), 'reaction', new.user_id, jsonb_build_object('ref', new.activity_id, 'activity_id', new.activity_id)); return new; end $$;
drop trigger if exists reaction_notify on public.activity_reactions;
create trigger reaction_notify after insert on public.activity_reactions for each row execute function public.trg_reaction_notify();

-- Automatic posts (level-ups, achievements) from the app. Same limits as before plus restrictions.
create or replace function public.post_activity(p_kind text, p_body text, p_data jsonb, p_visibility text) returns bigint
language plpgsql security definer set search_path = public as $$
declare i bigint;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if is_restricted(auth.uid()) then return null; end if;
  if p_kind not in ('level', 'rank', 'achievement', 'boss', 'missions_done', 'challenge', 'guild', 'post', 'joined') then raise exception 'bad kind'; end if;
  if (select count(*) from activity where user_id = auth.uid() and created_at > now() - interval '1 day') >= 20 then return null; end if;
  insert into activity (user_id, kind, body, data, visibility) values (auth.uid(), p_kind, left(p_body, 500), coalesce(p_data, '{}'::jsonb), coalesce(p_visibility, 'friends')) returning id into i;
  return i;
end $$;

-- Posts people write: text, progress, questions, workouts, learning, habit milestones, photos, shares.
create or replace function public.post_create(p_kind text, p_body text, p_visibility text default 'friends', p_media text[] default '{}', p_shared_from bigint default null, p_data jsonb default '{}'::jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare i bigint; m text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_kind not in ('post', 'progress', 'question', 'workout', 'learning', 'habit', 'achievement', 'challenge', 'share') then raise exception 'bad kind'; end if;
  if p_visibility not in ('public', 'friends', 'private') then raise exception 'bad visibility'; end if;
  if length(trim(coalesce(p_body, ''))) not between 1 and 500 then raise exception 'Posts are 1–500 characters.'; end if;
  perform guard_public_post(p_body);
  if (select count(*) from activity where user_id = auth.uid() and created_at > now() - interval '1 day') >= 20 then raise exception 'You have posted a lot today. Try again tomorrow.'; end if;
  if cardinality(coalesce(p_media, '{}')) > 4 then raise exception 'Up to 4 photos.'; end if;
  foreach m in array coalesce(p_media, '{}') loop
    if m !~ ('^' || auth.uid()::text || '/[0-9a-f-]{36}\.(jpg|png|webp)$') then raise exception 'bad media path'; end if;
  end loop;
  if p_shared_from is not null and not can_see_activity(p_shared_from) then raise exception 'not allowed'; end if;
  insert into activity (user_id, kind, body, data, visibility, media, shared_from)
    values (auth.uid(), case when p_shared_from is not null then 'share' else p_kind end, trim(p_body), coalesce(p_data, '{}'::jsonb), p_visibility, coalesce(p_media, '{}'), p_shared_from)
    returning id into i;
  return i;
end $$;

-- The feed. filter: item (one post, p_item) | all (me + friends + following) | following | friends | groups (guildmates) | discover (public, ranked) | mine.
create or replace function public.feed(p_filter text default 'all', p_before timestamptz default null, p_limit int default 30, p_item bigint default null)
returns table (id bigint, user_id uuid, name text, username text, crest jsonb, kind text, body text, data jsonb, media text[], visibility text, shared_from bigint,
  shared_body text, shared_name text, created_at timestamptz, reactions jsonb, my_reaction text, comments int, score double precision)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare ids bigint[]; lim int := least(greatest(p_limit, 1), 100);
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_filter = 'discover' then
    -- Rank only the newest 500 public posts of the last 14 days (bounded cost).
    select array_agg(t.id) into ids from (
      select a.id from activity a where a.visibility = 'public' and not a.hidden and a.created_at > now() - interval '14 days' and a.user_id <> auth.uid()
      order by a.created_at desc limit 500) t;
  else
    -- Newest first; the created_at index lets this stop as soon as enough visible posts are found.
    select array_agg(t.id) into ids from (
      select a.id from activity a
      where (p_before is null or a.created_at < p_before)
        and case p_filter
          when 'item' then a.id = p_item
          when 'mine' then a.user_id = auth.uid()
          when 'following' then exists (select 1 from follows f where f.follower = auth.uid() and f.followee = a.user_id)
          when 'friends' then is_friend(auth.uid(), a.user_id)
          when 'groups' then guild_of(auth.uid()) is not null and a.user_id <> auth.uid() and guild_of(a.user_id) = guild_of(auth.uid())
          else a.user_id = auth.uid() or is_friend(auth.uid(), a.user_id) or exists (select 1 from follows f where f.follower = auth.uid() and f.followee = a.user_id) end
        and can_see_activity(a.id)
      order by a.created_at desc limit lim) t;
  end if;
  return query
    with scored as (
      select s.*,
        (select count(*) from activity_reactions r where r.activity_id = s.id)::int as n_react,
        (select count(*) from activity_comments c where c.activity_id = s.id and not c.hidden)::int as n_comm
      from activity s where s.id = any(coalesce(ids, '{}')) and can_see_activity(s.id)
    ), ranked as (
      -- Discover favours real discussion (comments, questions, progress) over likes, decaying with age.
      select sc.*, ((sc.n_react + 3 * sc.n_comm + case when sc.kind = 'question' then 4 when sc.kind in ('progress', 'workout', 'learning') then 2 else 0 end + 1)
        / power(extract(epoch from (now() - sc.created_at)) / 3600 + 2, 1.4))::double precision as rank_score
      from scored sc
    )
    select r.id, r.user_id, p.name, p.username, case when p.share_stats or p.id = auth.uid() then p.crest else '{}'::jsonb end, r.kind, r.body, r.data, r.media, r.visibility, r.shared_from,
      case when r.shared_from is not null and can_see_activity(r.shared_from) then (select o.body from activity o where o.id = r.shared_from) end,
      case when r.shared_from is not null and can_see_activity(r.shared_from) then (select op.name from activity o join profiles op on op.id = o.user_id where o.id = r.shared_from) end,
      r.created_at,
      coalesce((select jsonb_object_agg(t.emoji, t.n) from (select x.emoji, count(*) as n from activity_reactions x where x.activity_id = r.id group by x.emoji) t), '{}'::jsonb),
      (select x.emoji from activity_reactions x where x.activity_id = r.id and x.user_id = auth.uid()),
      r.n_comm, r.rank_score
    from ranked r join profiles p on p.id = r.user_id
    order by case when p_filter = 'discover' then r.rank_score end desc nulls last, r.created_at desc
    limit lim;
end $$;

create or replace function public.activity_comments_for(p_activity bigint) returns table (id bigint, user_id uuid, name text, body text, parent_id bigint, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.id, c.user_id, p.name, c.body, c.parent_id, c.created_at from activity_comments c join profiles p on p.id = c.user_id
  where c.activity_id = p_activity and can_see_activity(p_activity) and (not c.hidden or c.user_id = auth.uid()) and not is_blocked(auth.uid(), c.user_id)
  order by c.created_at
$$;

-- =================================================================================================
-- End-to-end encryption: public device keys
-- =================================================================================================
-- Each app install creates an X25519 key (for receiving message keys) and an Ed25519 key (for
-- signing what it sends). Private keys never leave the device. The server only relays public keys.
create table if not exists public.device_keys (
  device_id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  dh_pub text not null check (dh_pub ~ '^[A-Za-z0-9+/]{43}=$'),   -- 32-byte X25519 public key, base64
  sign_pub text not null check (sign_pub ~ '^[A-Za-z0-9+/]{43}=$'), -- 32-byte Ed25519 public key, base64
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index if not exists device_keys_user_idx on public.device_keys (user_id) where revoked_at is null;
alter table public.device_keys enable row level security;
create policy "public keys are readable" on public.device_keys for select to authenticated using (true);
revoke insert, update, delete on public.device_keys from authenticated, anon;

-- Register this device's public keys. The key pair must be new (no silent key replacement): a
-- changed key is always a new device id, which other people's apps flag as a key change.
create or replace function public.register_device(p_device uuid, p_dh text, p_sign text) returns void language plpgsql security definer set search_path = public as $$
declare existing device_keys;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into existing from device_keys where device_id = p_device;
  if existing.device_id is not null then
    if existing.user_id <> auth.uid() or existing.dh_pub <> p_dh or existing.sign_pub <> p_sign then raise exception 'device id already used'; end if;
    if existing.revoked_at is not null then raise exception 'this device was signed out of encrypted chat'; end if;
    return;
  end if;
  if (select count(*) from device_keys where user_id = auth.uid() and created_at > now() - interval '1 day') >= 10 then raise exception 'too many new devices today'; end if;
  insert into device_keys (device_id, user_id, dh_pub, sign_pub) values (p_device, auth.uid(), p_dh, p_sign);
  -- At most 5 active devices: the oldest is signed out of encrypted chat.
  update device_keys set revoked_at = now() where device_id in (
    select device_id from device_keys where user_id = auth.uid() and revoked_at is null order by created_at desc offset 5);
end $$;

create or replace function public.revoke_device(p_device uuid) returns void language sql security definer set search_path = public as $$
  update device_keys set revoked_at = now() where device_id = p_device and user_id = auth.uid() and revoked_at is null
$$;

create or replace function public.my_devices() returns table (device_id uuid, dh_pub text, sign_pub text, created_at timestamptz, revoked_at timestamptz)
language sql stable security definer set search_path = public as $$
  select device_id, dh_pub, sign_pub, created_at, revoked_at from device_keys where user_id = auth.uid() order by created_at desc
$$;

-- Active device keys of everyone in a conversation (the sender encrypts the message key to each).
create or replace function public.conversation_devices(c uuid) returns table (user_id uuid, device_id uuid, dh_pub text, sign_pub text)
language sql stable security definer set search_path = public as $$
  select d.user_id, d.device_id, d.dh_pub, d.sign_pub from device_keys d
  join conversation_members m on m.user_id = d.user_id and m.conversation_id = c
  where d.revoked_at is null and in_conversation(c)
$$;

-- Keys of any device (including revoked ones) — to verify signatures on older messages.
create or replace function public.device_key(p_device uuid) returns table (user_id uuid, device_id uuid, dh_pub text, sign_pub text, revoked_at timestamptz)
language sql stable security definer set search_path = public as $$
  select user_id, device_id, dh_pub, sign_pub, revoked_at from device_keys where device_id = p_device
$$;

-- =================================================================================================
-- Conversations: groups with roles, pins, joined_at (no history for new members), receipts.
-- =================================================================================================
alter table public.conversations
  add column if not exists description text not null default '',
  add column if not exists avatar_path text,
  add column if not exists pinned bigint[] not null default '{}';
alter table public.conversations drop constraint if exists conversations_description_check;
alter table public.conversations add constraint conversations_description_check check (length(description) <= 200 and cardinality(pinned) <= 10);

alter table public.conversation_members
  add column if not exists role text not null default 'member',
  add column if not exists joined_at timestamptz not null default now(),
  add column if not exists last_delivered timestamptz,
  add column if not exists muted boolean not null default false;
alter table public.conversation_members drop constraint if exists conversation_members_role_check;
alter table public.conversation_members add constraint conversation_members_role_check check (role in ('owner', 'admin', 'member'));
-- Existing members keep their history.
update public.conversation_members m set joined_at = c.created_at from public.conversations c where c.id = m.conversation_id and m.joined_at > c.created_at;
update public.conversation_members m set role = 'owner' from public.conversations c where c.id = m.conversation_id and c.is_group and c.created_by = m.user_id;

-- Read positions are only visible through dm_receipts(), which applies read-receipt settings.
revoke select, insert, update on public.conversation_members from authenticated, anon;
grant select (conversation_id, user_id, status, role, joined_at, muted) on public.conversation_members to authenticated;
grant update (muted) on public.conversation_members to authenticated;
revoke insert, update on public.conversations from authenticated, anon;

create or replace function public.member_role(c uuid, uid uuid) returns text language sql stable security definer set search_path = public as $$
  select role from conversation_members where conversation_id = c and user_id = uid
$$;

create or replace function public.can_read_dm(c uuid, created timestamptz) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from conversation_members m where m.conversation_id = c and m.user_id = auth.uid() and created >= m.joined_at)
$$;

-- Direct messages: ciphertext only.
alter table public.direct_messages alter column body drop not null;
alter table public.direct_messages drop constraint if exists direct_messages_body_check;
alter table public.direct_messages drop constraint if exists direct_messages_kind_check;
alter table public.direct_messages add constraint direct_messages_kind_check check (kind in ('text', 'achievement', 'challenge', 'progress', 'system'));
alter table public.direct_messages
  add column if not exists enc jsonb,
  add column if not exists reply_to bigint references public.direct_messages on delete set null,
  add column if not exists edited_at timestamptz,
  add column if not exists deleted_at timestamptz;
alter table public.direct_messages drop constraint if exists direct_messages_content_check;
alter table public.direct_messages add constraint direct_messages_content_check check (
  (body is null or length(body) between 1 and 2000) and (enc is null or octet_length(enc::text) <= 262144));
create index if not exists direct_messages_conv_idx on public.direct_messages (conversation_id, created_at desc);

drop policy if exists "read messages" on public.direct_messages;
create policy "read messages" on public.direct_messages for select using (public.can_read_dm(conversation_id, created_at) and not public.is_blocked(auth.uid(), sender_id));
drop policy if exists "send messages" on public.direct_messages;
-- New messages must be encrypted envelopes; no plaintext body can be inserted by clients.
create policy "send messages" on public.direct_messages for insert with check (
  auth.uid() = sender_id and body is null and enc is not null and kind = 'text' and deleted_at is null and edited_at is null
  and exists (select 1 from public.conversation_members m where m.conversation_id = direct_messages.conversation_id and m.user_id = auth.uid() and m.status = 'active')
  and not exists (select 1 from public.conversation_members o where o.conversation_id = direct_messages.conversation_id and o.user_id <> auth.uid() and public.is_blocked(auth.uid(), o.user_id)));
revoke insert, update on public.direct_messages from authenticated, anon;
grant insert (conversation_id, sender_id, enc, reply_to, kind) on public.direct_messages to authenticated;

create or replace function public.trg_dm_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or new.kind = 'system' then return new; end if; -- system notes come only from definer functions
  if is_restricted(auth.uid(), array['suspend']) then raise exception 'Your account is restricted right now.'; end if;
  if (select count(*) from direct_messages where sender_id = auth.uid() and created_at > now() - interval '1 minute') >= 40 then raise exception 'Slow down a little — too many messages.'; end if;
  if jsonb_typeof(new.enc) <> 'object' or new.enc ->> 'v' is null or new.enc ->> 'c' is null or jsonb_typeof(new.enc -> 'k') <> 'object' then raise exception 'bad envelope'; end if;
  if new.reply_to is not null and not exists (select 1 from direct_messages r where r.id = new.reply_to and r.conversation_id = new.conversation_id) then new.reply_to := null; end if;
  return new;
end $$;
drop trigger if exists dm_guard on public.direct_messages;
create trigger dm_guard before insert on public.direct_messages for each row execute function public.trg_dm_guard();

-- Edit (replace the envelope) or delete (erase the envelope) your own message.
create or replace function public.dm_edit(p_id bigint, p_enc jsonb) returns void language plpgsql security definer set search_path = public as $$
begin
  if jsonb_typeof(p_enc) <> 'object' or p_enc ->> 'c' is null or octet_length(p_enc::text) > 262144 then raise exception 'bad envelope'; end if;
  update direct_messages set enc = p_enc, body = null, edited_at = now()
  where id = p_id and sender_id = auth.uid() and deleted_at is null and kind = 'text' and created_at > now() - interval '2 days';
  if not found then raise exception 'You can edit your own messages for 2 days.'; end if;
end $$;

create or replace function public.dm_delete(p_id bigint) returns void language plpgsql security definer set search_path = public as $$
begin
  update direct_messages set enc = null, body = null, data = '{}'::jsonb, deleted_at = now() where id = p_id and sender_id = auth.uid() and deleted_at is null;
  if not found then raise exception 'not allowed'; end if;
  delete from dm_reactions where message_id = p_id;
end $$;

create or replace function public.dm_system(c uuid, p_body text) returns void language sql security definer set search_path = public as $$
  insert into direct_messages (conversation_id, sender_id, kind, body) values (c, auth.uid(), 'system', left(p_body, 300))
$$;
revoke all on function public.dm_system(uuid, text) from public, anon, authenticated;

-- Delivered / read markers and accepting requests.
create or replace function public.dm_mark(c uuid, p_read boolean default true) returns void language sql security definer set search_path = public as $$
  update conversation_members set last_delivered = now(), last_read = case when p_read then now() else last_read end
  where conversation_id = c and user_id = auth.uid()
$$;

create or replace function public.dm_accept(c uuid) returns void language sql security definer set search_path = public as $$
  update conversation_members set status = 'active', last_read = now(), last_delivered = now() where conversation_id = c and user_id = auth.uid()
$$;

-- Other members' delivered/read positions. Read positions are shared only when both you and they
-- have read receipts on (like most messengers); delivered is always shared.
create or replace function public.dm_receipts(c uuid) returns table (user_id uuid, last_delivered timestamptz, last_read timestamptz)
language sql stable security definer set search_path = public as $$
  select m.user_id, m.last_delivered,
    case when p.read_receipts and (select read_receipts from profiles where id = auth.uid()) then m.last_read end
  from conversation_members m join profiles p on p.id = m.user_id
  where m.conversation_id = c and m.user_id <> auth.uid() and in_conversation(c) and m.status = 'active'
$$;

-- One-to-one chat start (unchanged rules) – kept, plus the suspend check.
create or replace function public.dm_start(target uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare c uuid; pol text; friends boolean;
begin
  if auth.uid() is null or target = auth.uid() or is_blocked(auth.uid(), target) then raise exception 'not allowed'; end if;
  if is_restricted(auth.uid(), array['suspend']) then raise exception 'Your account is restricted right now.'; end if;
  select cm.conversation_id into c from conversation_members cm join conversations v on v.id = cm.conversation_id and not v.is_group
    where cm.user_id = auth.uid() and exists (select 1 from conversation_members o where o.conversation_id = cm.conversation_id and o.user_id = target) limit 1;
  if c is not null then return c; end if;
  select dm_policy into pol from profiles where id = target;
  friends := is_friend(auth.uid(), target);
  if pol = 'nobody' or (pol = 'friends' and not friends) then raise exception 'this player only accepts messages from friends'; end if;
  if (select count(*) from conversations where created_by = auth.uid() and created_at > now() - interval '1 day') >= 30 then raise exception 'too many new chats today'; end if;
  insert into conversations (created_by) values (auth.uid()) returning id into c;
  insert into conversation_members (conversation_id, user_id, status, role) values (c, auth.uid(), 'active', 'member'), (c, target, case when friends then 'active' else 'request' end, 'member');
  return c;
end $$;

-- Groups.
create or replace function public.dm_group(p_name text, members uuid[]) returns uuid language plpgsql security definer set search_path = public as $$
declare c uuid; m uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if is_restricted(auth.uid(), array['suspend']) then raise exception 'Your account is restricted right now.'; end if;
  if cardinality(members) > 49 then raise exception 'Groups have up to 50 people.'; end if;
  if length(trim(coalesce(p_name, ''))) not between 1 and 40 then raise exception 'Group names are 1–40 characters.'; end if;
  if (select count(*) from conversations where created_by = auth.uid() and created_at > now() - interval '1 day') >= 30 then raise exception 'too many new chats today'; end if;
  insert into conversations (is_group, name, created_by) values (true, trim(p_name), auth.uid()) returning id into c;
  insert into conversation_members (conversation_id, user_id, role) values (c, auth.uid(), 'owner');
  foreach m in array members loop
    if is_friend(auth.uid(), m) and not is_blocked(auth.uid(), m) then
      insert into conversation_members (conversation_id, user_id) values (c, m) on conflict do nothing;
      perform notify(m, 'group_added', auth.uid(), jsonb_build_object('ref', c, 'conversation_id', c, 'name', trim(p_name)));
    end if;
  end loop;
  perform dm_system(c, 'Group created');
  return c;
end $$;

create or replace function public.group_update(c uuid, p_name text, p_description text, p_avatar text default null) returns void language plpgsql security definer set search_path = public as $$
begin
  if member_role(c, auth.uid()) not in ('owner', 'admin') then raise exception 'Only group admins can do that.'; end if;
  if length(trim(coalesce(p_name, ''))) not between 1 and 40 then raise exception 'Group names are 1–40 characters.'; end if;
  if p_avatar is not null and p_avatar !~ ('^' || c::text || '/') then raise exception 'bad image path'; end if;
  update conversations set name = trim(p_name), description = left(coalesce(p_description, ''), 200), avatar_path = coalesce(p_avatar, avatar_path) where id = c and is_group;
  perform dm_system(c, 'Group details updated');
end $$;

create or replace function public.group_add(c uuid, target uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if member_role(c, auth.uid()) not in ('owner', 'admin') then raise exception 'Only group admins can add people.'; end if;
  if not (select is_group from conversations where id = c) then raise exception 'not a group'; end if;
  if not is_friend(auth.uid(), target) or is_blocked(auth.uid(), target) then raise exception 'You can add your friends.'; end if;
  if (select count(*) from conversation_members where conversation_id = c) >= 50 then raise exception 'Groups have up to 50 people.'; end if;
  -- joined_at = now(): the new member cannot read (or decrypt) earlier messages.
  insert into conversation_members (conversation_id, user_id, joined_at) values (c, target, now()) on conflict do nothing;
  if found then
    perform dm_system(c, coalesce((select name from profiles where id = target), 'Someone') || ' was added');
    perform notify(target, 'group_added', auth.uid(), jsonb_build_object('ref', c, 'conversation_id', c, 'name', (select name from conversations where id = c)));
  end if;
end $$;

create or replace function public.group_remove(c uuid, target uuid) returns void language plpgsql security definer set search_path = public as $$
declare mine text := member_role(c, auth.uid()); theirs text := member_role(c, target);
begin
  if theirs is null then return; end if;
  if target = auth.uid() then raise exception 'Use leave instead.'; end if;
  if theirs = 'owner' or mine is null or mine = 'member' or (mine = 'admin' and theirs = 'admin') then raise exception 'not allowed'; end if;
  delete from conversation_members where conversation_id = c and user_id = target;
  perform dm_system(c, coalesce((select name from profiles where id = target), 'Someone') || ' was removed');
end $$;

create or replace function public.group_set_role(c uuid, target uuid, p_role text) returns void language plpgsql security definer set search_path = public as $$
begin
  if member_role(c, auth.uid()) <> 'owner' then raise exception 'Only the owner can change roles.'; end if;
  if p_role not in ('admin', 'member', 'owner') or target = auth.uid() or member_role(c, target) is null then raise exception 'not allowed'; end if;
  if p_role = 'owner' then update conversation_members set role = 'admin' where conversation_id = c and user_id = auth.uid(); end if;
  update conversation_members set role = p_role where conversation_id = c and user_id = target;
end $$;

create or replace function public.group_leave(c uuid) returns void language plpgsql security definer set search_path = public as $$
declare was text := member_role(c, auth.uid()); nxt uuid;
begin
  if was is null then return; end if;
  perform dm_system(c, coalesce((select name from profiles where id = auth.uid()), 'Someone') || ' left');
  delete from conversation_members where conversation_id = c and user_id = auth.uid();
  if was = 'owner' then
    select user_id into nxt from conversation_members where conversation_id = c order by (role = 'admin') desc, joined_at limit 1;
    if nxt is null then delete from conversations where id = c; else update conversation_members set role = 'owner' where conversation_id = c and user_id = nxt; end if;
  elsif not exists (select 1 from conversation_members where conversation_id = c) then
    delete from conversations where id = c;
  end if;
end $$;

create or replace function public.group_pin(c uuid, p_message bigint, p_on boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not in_conversation(c) then raise exception 'not allowed'; end if;
  if (select is_group from conversations where id = c) and member_role(c, auth.uid()) not in ('owner', 'admin') then raise exception 'Only group admins can pin.'; end if;
  if not exists (select 1 from direct_messages where id = p_message and conversation_id = c and deleted_at is null) then raise exception 'not found'; end if;
  update conversations set pinned = case when p_on then (select array_agg(distinct x) from unnest(array_append(pinned, p_message)) x) else array_remove(pinned, p_message) end where id = c;
end $$;

create or replace function public.conversation_info(c uuid) returns table (id uuid, is_group boolean, name text, description text, avatar_path text, pinned bigint[], created_by uuid, created_at timestamptz, my_role text, my_status text, muted boolean)
language sql stable security definer set search_path = public as $$
  select v.id, v.is_group, v.name, v.description, v.avatar_path, v.pinned, v.created_by, v.created_at, m.role, m.status, m.muted
  from conversations v join conversation_members m on m.conversation_id = v.id and m.user_id = auth.uid() where v.id = c
$$;

create or replace function public.conversation_people(c uuid) returns table (user_id uuid, name text, username text, crest jsonb, role text, status text, joined_at timestamptz, last_active timestamptz)
language sql stable security definer set search_path = public as $$
  select m.user_id, p.name, p.username, case when p.share_stats then p.crest else '{}'::jsonb end, m.role, m.status, m.joined_at, visible_last_active(m.user_id)
  from conversation_members m join profiles p on p.id = m.user_id where m.conversation_id = c and in_conversation(c)
  order by (m.role = 'owner') desc, (m.role = 'admin') desc, p.name
$$;

-- Inbox: last message envelope (decrypted on the device), unread count, roles.
drop function if exists public.dm_inbox();
create or replace function public.dm_inbox() returns table (conversation_id uuid, is_group boolean, name text, avatar_path text, other_id uuid, other_name text, other_last_active timestamptz,
  status text, role text, muted boolean, members int, last_id bigint, last_sender uuid, last_kind text, last_body text, last_enc jsonb, last_deleted boolean, last_at timestamptz, unread int)
language sql stable security definer set search_path = public as $$
  select v.id, v.is_group, v.name, v.avatar_path, o.user_id, op.name, case when o.user_id is not null then visible_last_active(o.user_id) end,
    me.status, me.role, me.muted, (select count(*)::int from conversation_members x where x.conversation_id = v.id),
    l.id, l.sender_id, l.kind, l.body, l.enc, l.deleted_at is not null, l.created_at,
    (select count(*)::int from direct_messages d where d.conversation_id = v.id and d.sender_id <> auth.uid() and d.created_at >= me.joined_at and d.kind <> 'system'
       and not is_blocked(auth.uid(), d.sender_id) and (me.last_read is null or d.created_at > me.last_read))
  from conversations v
  join conversation_members me on me.conversation_id = v.id and me.user_id = auth.uid()
  left join lateral (select x.user_id from conversation_members x where x.conversation_id = v.id and x.user_id <> auth.uid() and not v.is_group limit 1) o on true
  left join profiles op on op.id = o.user_id
  left join lateral (select d.* from direct_messages d where d.conversation_id = v.id and d.created_at >= me.joined_at and not is_blocked(auth.uid(), d.sender_id)
                     order by d.created_at desc limit 1) l on true
  where o.user_id is null or not is_blocked(auth.uid(), o.user_id)
  order by coalesce(l.created_at, v.created_at) desc
$$;

-- =================================================================================================
-- Storage: encrypted chat files and post photos (private buckets).
-- =================================================================================================
do $$ begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
      ('dm-media', 'dm-media', false, 10485760, array['application/octet-stream']),
      ('post-media', 'post-media', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;
  end if;
end $$;

create or replace function public.in_conversation_text(c text) returns boolean language plpgsql stable security definer set search_path = public as $$
begin return in_conversation(c::uuid); exception when others then return false; end $$;

do $$ begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'objects') then
    -- Chat files are encrypted on the device before upload; path: <conversation>/<uploader>/<uuid>.bin
    execute $p$create policy "chat files: members upload" on storage.objects for insert to authenticated with check (
      bucket_id = 'dm-media' and public.in_conversation_text((storage.foldername(name))[1]) and (storage.foldername(name))[2] = auth.uid()::text)$p$;
    execute $p$create policy "chat files: members read" on storage.objects for select to authenticated using (
      bucket_id = 'dm-media' and public.in_conversation_text((storage.foldername(name))[1]))$p$;
    execute $p$create policy "chat files: uploader deletes" on storage.objects for delete to authenticated using (
      bucket_id = 'dm-media' and (storage.foldername(name))[2] = auth.uid()::text)$p$;
    -- Post photos: path <uid>/<uuid>.jpg. Readable only by people who can see a post that uses it.
    execute $p$create policy "post photos: owner uploads" on storage.objects for insert to authenticated with check (
      bucket_id = 'post-media' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
    execute $p$create policy "post photos: visible posts" on storage.objects for select to authenticated using (
      bucket_id = 'post-media' and ((storage.foldername(name))[1] = auth.uid()::text
        or exists (select 1 from public.activity a where name = any(a.media) and public.can_see_activity(a.id))))$p$;
    execute $p$create policy "post photos: owner deletes" on storage.objects for delete to authenticated using (
      bucket_id = 'post-media' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
  end if;
end $$;

-- =================================================================================================
-- Realtime authorization: private broadcast/presence topics.
--   dm:<conversation id>  typing indicators and live receipts — members only
--   room:<room id>        online members of a server/guild/challenge room — people who can use it
-- (Turn off "Allow public access" for Realtime in the Supabase dashboard so only private channels work.)
-- =================================================================================================
create or replace function public.realtime_topic_allowed(t text) returns boolean language plpgsql stable security definer set search_path = public as $$
declare k text := split_part(t, ':', 1); rest text := substr(t, length(split_part(t, ':', 1)) + 2);
begin
  if auth.uid() is null or rest = '' then return false; end if;
  if k = 'dm' then return in_conversation(rest::uuid); end if;
  if k = 'room' then return can_use_room(rest); end if;
  return false;
exception when others then return false;
end $$;

do $$ begin
  if exists (select 1 from information_schema.tables where table_schema = 'realtime' and table_name = 'messages') then
    execute $p$create policy "private topics: members listen" on realtime.messages for select to authenticated using (public.realtime_topic_allowed(realtime.topic()))$p$;
    execute $p$create policy "private topics: members send" on realtime.messages for insert to authenticated with check (public.realtime_topic_allowed(realtime.topic()))$p$;
  end if;
end $$;

-- =================================================================================================
-- Friends & player cards: online status follows each person's switch.
-- =================================================================================================
create or replace function public.my_friends() returns table (id uuid, name text, crest jsonb, status text, incoming boolean, partner boolean, week_xp int, last_active timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.crest, f.status, f.requested_by <> auth.uid(), f.partner,
    coalesce((select sum(x.amount) from xp_events x where x.user_id = p.id and x.day >= (now() at time zone 'utc')::date - 6 and x.source not in ('reflection', 'reset')), 0)::int,
    case when f.status = 'accepted' then visible_last_active(p.id) end
  from friendships f join profiles p on p.id = case when f.user_a = auth.uid() then f.user_b else f.user_a end
  where auth.uid() in (f.user_a, f.user_b)
$$;

create or replace function public.player_card(target uuid) returns table (id uuid, name text, username text, country text, bio text, crest jsonb, league text, guild_id uuid, guild_name text, is_friend boolean, friend_status text, partner boolean, following boolean, season_xp int, last_active timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.username, p.country, p.bio, case when p.share_stats or p.id = auth.uid() then p.crest else '{}'::jsonb end,
    coalesce((select sl.league from season_leagues sl where sl.user_id = p.id and sl.season = season_start()), league_for_xp(lifetime_xp(p.id))),
    guild_of(p.id), (select g.name from guilds g where g.id = guild_of(p.id)),
    is_friend(auth.uid(), p.id),
    (select case when f.status = 'accepted' then 'friends' when f.requested_by = auth.uid() then 'sent' else 'received' end from friendships f where f.user_a = least(auth.uid(), p.id) and f.user_b = greatest(auth.uid(), p.id)),
    coalesce((select f.partner from friendships f where f.user_a = least(auth.uid(), p.id) and f.user_b = greatest(auth.uid(), p.id)), false),
    exists (select 1 from follows w where w.follower = auth.uid() and w.followee = p.id),
    case when p.share_stats or p.id = auth.uid() then season_xp(p.id, season_start()) else null end,
    case when is_friend(auth.uid(), p.id) or p.id = auth.uid() then visible_last_active(p.id) end
  from profiles p where p.id = target and (not p.private_profile or p.id = auth.uid()) and not is_blocked(auth.uid(), p.id)
$$;

-- =================================================================================================
-- Rankings: 'month' period (calendar month = season) in addition to week / season / all.
-- =================================================================================================
create or replace function public.leaderboard(p_scope text default 'global', p_period text default 'week', p_limit int default 100)
returns table (user_id uuid, name text, username text, country text, crest jsonb, league text, xp int, place int)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  since date := case p_period when 'week' then (now() at time zone 'utc')::date - 6 when 'season' then season_start() when 'month' then season_start() else '2000-01-01'::date end;
  my_country text; my_league text; my_guild uuid;
begin
  if me is null then raise exception 'not signed in'; end if;
  select p.country into my_country from profiles p where p.id = me;
  my_league := league_of(me);
  select gm.guild_id into my_guild from guild_members gm where gm.user_id = me;
  return query
    with board as (
      select p.id, p.name, p.username, p.country, case when p.share_stats or p.id = me then p.crest else '{}'::jsonb end as crest,
        coalesce((select sl.league from season_leagues sl where sl.user_id = p.id and sl.season = season_start()), league_for_xp(lifetime_xp(p.id))) as league,
        coalesce(sum(x.amount), 0)::int as xp
      from profiles p
      join xp_events x on x.user_id = p.id and x.day >= since and x.source not in ('reflection', 'reset')
      where (not p.private_profile or p.id = me) and not is_blocked(me, p.id)
        and case p_scope
          when 'country' then p.country is not null and p.country = my_country
          when 'friends' then p.id = me or is_friend(me, p.id)
          when 'league' then coalesce((select sl.league from season_leagues sl where sl.user_id = p.id and sl.season = season_start()), league_for_xp(lifetime_xp(p.id))) = my_league
          when 'guild' then my_guild is not null and exists (select 1 from guild_members g where g.user_id = p.id and g.guild_id = my_guild)
          else true end
      group by p.id
    )
    select b.id, b.name, b.username, b.country, b.crest, b.league, b.xp, (rank() over (order by b.xp desc))::int
    from board b order by b.xp desc limit least(p_limit, 100000);
end $$;

-- =================================================================================================
-- Challenges: required days, badges, progress, invites.
-- =================================================================================================
alter table public.events
  add column if not exists required_days int not null default 0,
  add column if not exists badge text not null default '',
  add column if not exists category text not null default 'discipline';

update public.events set required_days = 5, badge = 'discipline-week', category = 'discipline' where id = 'discipline-7-2026-11';
update public.events set required_days = 24, badge = 'winter-arc', category = 'discipline' where id = 'winter-arc-2026';
update public.events set required_days = 12, badge = 'iron-month', category = 'fitness' where id = 'fitness-2026-12';
update public.events set required_days = 25, badge = 'bookworm', category = 'learning' where id = 'reading-2026-12';
update public.events set required_days = 10, badge = 'steady-flame', category = 'discipline' where id = 'consistency-2026-12';
update public.events set badge = 'guild-banner', category = 'guild' where id = 'guild-war-2026-12';

insert into public.events (id, title, description, rules, starts, ends, kind, sources, reward, required_days, badge, category) values
  ('consistency-100-2026', '100-Day Consistency Challenge', 'Show up for 100 days. Any mission counts — the point is the streak of effort, not intensity.',
    array['Any mission counts once a day', 'Finish with 80 active days to earn the badge', 'Missed days never reset you'], '2026-12-01', '2027-03-10', 'solo', '{}', 'Centurion title', 80, 'centurion', 'discipline'),
  ('daily-workout-2026-12', 'Daily Workout Challenge', 'Move every day in December — a walk counts. Rest when your body asks.',
    array['Workouts and training missions count', 'Pain means stop', 'Finish with 25 active days'], '2026-12-01', '2026-12-31', 'solo', array['workout','habit'], 'Daily Mover frame', 25, 'daily-mover', 'fitness')
on conflict (id) do nothing;

create table if not exists public.event_badges (
  user_id uuid not null references auth.users on delete cascade,
  event_id text not null references public.events on delete cascade,
  awarded_at timestamptz not null default now(),
  primary key (user_id, event_id)
);
alter table public.event_badges enable row level security;
create policy "read badges" on public.event_badges for select to authenticated using (true);
revoke insert, update, delete on public.event_badges from authenticated, anon;

-- Joining needs a function now so suspended accounts can't, and so rows can't be forged.
revoke insert, update on public.event_participants from authenticated, anon;
create or replace function public.event_join(p_event text, p_join boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_join then
    if is_restricted(auth.uid(), array['suspend']) then raise exception 'Your account is restricted right now.'; end if;
    if (select ends from events where id = p_event) < (now() at time zone 'utc')::date then raise exception 'This challenge has ended.'; end if;
    insert into event_participants (event_id, user_id) values (p_event, auth.uid()) on conflict do nothing;
  else
    delete from event_participants where event_id = p_event and user_id = auth.uid();
  end if;
end $$;

create or replace function public.event_days(uid uuid, p_event text) returns int language sql stable security definer set search_path = public as $$
  select count(distinct x.day)::int from xp_events x join events e on e.id = p_event
  where x.user_id = uid and x.day between e.starts and least(e.ends, (now() at time zone 'utc')::date)
    and x.source not in ('reflection', 'reset') and (cardinality(e.sources) = 0 or x.source = any(e.sources))
$$;

create or replace function public.event_progress(p_event text) returns table (joined boolean, active_days int, elapsed_days int, total_days int, required_days int, xp int, place int, completed boolean, badge_awarded boolean)
language sql stable security definer set search_path = public as $$
  select exists (select 1 from event_participants ep where ep.event_id = e.id and ep.user_id = auth.uid()),
    event_days(auth.uid(), e.id),
    greatest(0, least(e.ends, (now() at time zone 'utc')::date) - e.starts + 1)::int,
    (e.ends - e.starts + 1)::int,
    e.required_days,
    coalesce((select b.xp from event_board(e.id) b where b.user_id = auth.uid()), 0),
    (select b.place from event_board(e.id) b where b.user_id = auth.uid()),
    e.required_days > 0 and event_days(auth.uid(), e.id) >= e.required_days,
    exists (select 1 from event_badges eb where eb.event_id = e.id and eb.user_id = auth.uid())
  from events e where e.id = p_event
$$;

create or replace function public.event_claim(p_event text) returns boolean language plpgsql security definer set search_path = public as $$
declare req int;
begin
  if not exists (select 1 from event_participants where event_id = p_event and user_id = auth.uid()) then raise exception 'Join the challenge first.'; end if;
  select required_days into req from events where id = p_event;
  if req = 0 or event_days(auth.uid(), p_event) < req then return false; end if;
  insert into event_badges (user_id, event_id) values (auth.uid(), p_event) on conflict do nothing;
  perform notify(auth.uid(), 'challenge_complete', null, jsonb_build_object('ref', p_event, 'event_id', p_event));
  return true;
end $$;

create or replace function public.event_invite(p_event text, target uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_friend(auth.uid(), target) then raise exception 'You can invite friends.'; end if;
  if not exists (select 1 from events where id = p_event and ends >= (now() at time zone 'utc')::date) then raise exception 'not found'; end if;
  perform notify(target, 'challenge_invite', auth.uid(), jsonb_build_object('ref', p_event, 'event_id', p_event, 'title', (select title from events where id = p_event)));
end $$;

create or replace function public.my_badges(uid uuid default null) returns table (event_id text, title text, badge text, reward text, awarded_at timestamptz)
language sql stable security definer set search_path = public as $$
  select b.event_id, e.title, e.badge, e.reward, b.awarded_at from event_badges b join events e on e.id = b.event_id
  where b.user_id = coalesce(uid, auth.uid()) and not is_blocked(auth.uid(), b.user_id)
    and (b.user_id = auth.uid() or not (select private_profile from profiles where id = b.user_id))
  order by b.awarded_at desc
$$;

-- =================================================================================================
-- Reports, moderation queue, appeals
-- =================================================================================================
alter table public.reports
  add column if not exists comment_id bigint references public.activity_comments on delete set null,
  add column if not exists content text check (content is null or length(content) <= 4000), -- voluntarily submitted by the reporter
  add column if not exists status text not null default 'open',
  add column if not exists handled_by uuid references auth.users on delete set null,
  add column if not exists handled_at timestamptz,
  add column if not exists resolution text;
alter table public.reports drop constraint if exists reports_status_check;
alter table public.reports add constraint reports_status_check check (status in ('open', 'actioned', 'dismissed'));
alter table public.reports drop constraint if exists reports_reason_check;
alter table public.reports add constraint reports_reason_check check (length(reason) between 2 and 500);
drop policy if exists "file reports" on public.reports;
revoke insert, update on public.reports from authenticated, anon;
create policy "see my reports" on public.reports for select using (auth.uid() = reporter_id);

-- File a report. p_kind: user | room_message | activity | comment | dm. For encrypted chats the server
-- cannot see the message, so the reporter may choose to include the decrypted text (p_content).
-- Three independent reports hide public content until a moderator reviews it.
create or replace function public.report_content(p_kind text, p_ref bigint, p_user uuid, p_reason text, p_content text default null) returns void
language plpgsql security definer set search_path = public as $$
declare target uuid := p_user; n int;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if (select count(*) from reports where reporter_id = auth.uid() and created_at > now() - interval '1 day') >= 30 then raise exception 'too many reports today'; end if;
  if p_kind = 'room_message' then
    select user_id into target from community_messages where id = p_ref and can_use_room(community_id);
    if target is null then raise exception 'not found'; end if;
    insert into reports (reporter_id, reported_user, message_id, reason, content) values (auth.uid(), target, p_ref, p_reason, left(p_content, 4000));
    select count(distinct reporter_id) into n from reports where message_id = p_ref and status = 'open';
    if n >= 3 then update community_messages set hidden = true where id = p_ref; end if;
  elsif p_kind = 'activity' then
    if not can_see_activity(p_ref) then raise exception 'not found'; end if;
    select user_id into target from activity where id = p_ref;
    insert into reports (reporter_id, reported_user, activity_id, reason, content) values (auth.uid(), target, p_ref, p_reason, left(p_content, 4000));
    select count(distinct reporter_id) into n from reports where activity_id = p_ref and status = 'open';
    if n >= 3 then update activity set hidden = true where id = p_ref; end if;
  elsif p_kind = 'comment' then
    select user_id into target from activity_comments where id = p_ref and can_see_activity(activity_id);
    if target is null then raise exception 'not found'; end if;
    insert into reports (reporter_id, reported_user, comment_id, reason, content) values (auth.uid(), target, p_ref, p_reason, left(p_content, 4000));
    select count(distinct reporter_id) into n from reports where comment_id = p_ref and status = 'open';
    if n >= 3 then update activity_comments set hidden = true where id = p_ref; end if;
  elsif p_kind = 'dm' then
    select sender_id into target from direct_messages d where d.id = p_ref and can_read_dm(d.conversation_id, d.created_at);
    if target is null or target = auth.uid() then raise exception 'not found'; end if;
    insert into reports (reporter_id, reported_user, dm_message_id, reason, content) values (auth.uid(), target, p_ref, p_reason, left(p_content, 4000));
  elsif p_kind = 'user' then
    if p_user is null or p_user = auth.uid() then raise exception 'not allowed'; end if;
    insert into reports (reporter_id, reported_user, reason, content) values (auth.uid(), p_user, p_reason, left(p_content, 4000));
  else raise exception 'bad kind'; end if;
end $$;

-- Moderator queue. Public content is shown as posted; for direct messages, moderators only ever see
-- what the reporter chose to submit — never the stored ciphertext or keys.
create or replace function public.mod_queue(p_status text default 'open') returns table (id bigint, created_at timestamptz, reporter_id uuid, reporter_name text, reported_user uuid, reported_name text,
  kind text, ref bigint, reason text, content text, public_body text, status text, resolution text, reports_on_user int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_mod(auth.uid()) then raise exception 'moderators only'; end if;
  return query
    select r.id, r.created_at, r.reporter_id, rp.name, r.reported_user, up.name,
      case when r.message_id is not null then 'room_message' when r.activity_id is not null then 'activity' when r.comment_id is not null then 'comment' when r.dm_message_id is not null then 'dm' else 'user' end,
      coalesce(r.message_id, r.activity_id, r.comment_id, r.dm_message_id), r.reason, r.content,
      coalesce((select m.body from community_messages m where m.id = r.message_id), (select a.body from activity a where a.id = r.activity_id), (select c.body from activity_comments c where c.id = r.comment_id)),
      r.status, r.resolution, (select count(*)::int from reports x where x.reported_user = r.reported_user and x.created_at > now() - interval '30 days')
    from reports r left join profiles rp on rp.id = r.reporter_id left join profiles up on up.id = r.reported_user
    where r.status = p_status order by r.created_at limit 200;
end $$;

-- action: dismiss (restores auto-hidden content) | remove (hides public content).
create or replace function public.mod_resolve(p_report bigint, p_action text, p_note text default '') returns void language plpgsql security definer set search_path = public as $$
declare r reports;
begin
  if not is_mod(auth.uid()) then raise exception 'moderators only'; end if;
  select * into r from reports where id = p_report;
  if r.id is null then raise exception 'not found'; end if;
  if p_action = 'remove' then
    update community_messages set hidden = true where id = r.message_id;
    update activity set hidden = true where id = r.activity_id;
    update activity_comments set hidden = true where id = r.comment_id;
    perform notify(r.reported_user, 'moderation', null, jsonb_build_object('ref', p_report, 'action', 'removed', 'note', left(p_note, 300)));
  elsif p_action = 'dismiss' then
    update community_messages set hidden = false where id = r.message_id;
    update activity set hidden = false where id = r.activity_id;
    update activity_comments set hidden = false where id = r.comment_id;
  else raise exception 'bad action'; end if;
  -- Resolve every open report about the same item together.
  update reports set status = case when p_action = 'remove' then 'actioned' else 'dismissed' end, handled_by = auth.uid(), handled_at = now(), resolution = left(p_note, 500)
  where status = 'open' and (id = p_report or (r.message_id is not null and message_id = r.message_id) or (r.activity_id is not null and activity_id = r.activity_id) or (r.comment_id is not null and comment_id = r.comment_id));
end $$;

create or replace function public.mod_restrict(p_user uuid, p_kind text, p_hours int, p_reason text) returns bigint language plpgsql security definer set search_path = public as $$
declare i bigint;
begin
  if not is_mod(auth.uid()) then raise exception 'moderators only'; end if;
  if p_user = auth.uid() or (is_mod(p_user) and (select role from profiles where id = auth.uid()) <> 'admin') then raise exception 'not allowed'; end if;
  insert into restrictions (user_id, kind, reason, until, created_by) values (p_user, p_kind, p_reason, case when p_hours > 0 then now() + make_interval(hours => p_hours) end, auth.uid()) returning id into i;
  perform notify(p_user, 'moderation', null, jsonb_build_object('ref', i, 'action', p_kind, 'note', left(p_reason, 300), 'restriction_id', i));
  return i;
end $$;

create or replace function public.mod_lift(p_restriction bigint) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_mod(auth.uid()) then raise exception 'moderators only'; end if;
  update restrictions set lifted_at = now() where id = p_restriction and lifted_at is null;
end $$;

create or replace function public.admin_set_role(p_user uuid, p_role text) returns void language plpgsql security definer set search_path = public as $$
begin
  if (select role from profiles where id = auth.uid()) <> 'admin' then raise exception 'admins only'; end if;
  if p_role not in ('member', 'moderator', 'admin') or p_user = auth.uid() then raise exception 'not allowed'; end if;
  update profiles set role = p_role where id = p_user;
end $$;

create table if not exists public.appeals (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  restriction_id bigint references public.restrictions on delete cascade,
  report_id bigint references public.reports on delete cascade,
  body text not null check (length(body) between 10 and 2000),
  status text not null default 'open' check (status in ('open', 'accepted', 'rejected')),
  decided_by uuid references auth.users on delete set null,
  decision_note text,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
alter table public.appeals enable row level security;
create policy "see my appeals" on public.appeals for select using (auth.uid() = user_id or public.is_mod(auth.uid()));
revoke insert, update on public.appeals from authenticated, anon;

create or replace function public.appeal_create(p_restriction bigint, p_report bigint, p_body text) returns bigint language plpgsql security definer set search_path = public as $$
declare i bigint;
begin
  if p_restriction is not null and not exists (select 1 from restrictions where id = p_restriction and user_id = auth.uid()) then raise exception 'not found'; end if;
  if p_report is not null and not exists (select 1 from reports where id = p_report and reported_user = auth.uid() and status = 'actioned') then raise exception 'not found'; end if;
  if p_restriction is null and p_report is null then raise exception 'Choose what you are appealing.'; end if;
  if exists (select 1 from appeals where user_id = auth.uid() and status = 'open' and (restriction_id = p_restriction or report_id = p_report)) then raise exception 'You already have an open appeal for this.'; end if;
  insert into appeals (user_id, restriction_id, report_id, body) values (auth.uid(), p_restriction, p_report, p_body) returning id into i;
  return i;
end $$;

create or replace function public.mod_decide_appeal(p_appeal bigint, p_accept boolean, p_note text default '') returns void language plpgsql security definer set search_path = public as $$
declare a appeals;
begin
  if not is_mod(auth.uid()) then raise exception 'moderators only'; end if;
  select * into a from appeals where id = p_appeal and status = 'open';
  if a.id is null then raise exception 'not found'; end if;
  if a.user_id = auth.uid() then raise exception 'not allowed'; end if;
  update appeals set status = case when p_accept then 'accepted' else 'rejected' end, decided_by = auth.uid(), decision_note = left(p_note, 500), decided_at = now() where id = p_appeal;
  if p_accept then
    update restrictions set lifted_at = now() where id = a.restriction_id and lifted_at is null;
    update community_messages set hidden = false where id = (select message_id from reports where id = a.report_id);
    update activity set hidden = false where id = (select activity_id from reports where id = a.report_id);
    update activity_comments set hidden = false where id = (select comment_id from reports where id = a.report_id);
  end if;
  perform notify(a.user_id, 'appeal', null, jsonb_build_object('ref', p_appeal, 'accepted', p_accept, 'note', left(p_note, 300)));
end $$;

create or replace function public.mod_appeals() returns table (id bigint, user_id uuid, name text, restriction_kind text, restriction_reason text, report_reason text, body text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_mod(auth.uid()) then raise exception 'moderators only'; end if;
  return query select a.id, a.user_id, p.name, r.kind, r.reason, rp.reason, a.body, a.created_at
    from appeals a join profiles p on p.id = a.user_id left join restrictions r on r.id = a.restriction_id left join reports rp on rp.id = a.report_id
    where a.status = 'open' order by a.created_at;
end $$;

-- Moderation outcomes against my own content (for appeals).
create or replace function public.my_moderation() returns table (kind text, id bigint, detail text, until timestamptz, created_at timestamptz, active boolean, appeal_status text)
language sql stable security definer set search_path = public as $$
  select 'restriction', r.id, r.kind || ': ' || r.reason, r.until, r.created_at, r.lifted_at is null and (r.until is null or r.until > now()),
    (select a.status from appeals a where a.restriction_id = r.id order by a.created_at desc limit 1)
  from restrictions r where r.user_id = auth.uid()
  union all
  select 'removal', rp.id, 'Removed: ' || coalesce(rp.resolution, rp.reason), null, rp.handled_at, true,
    (select a.status from appeals a where a.report_id = rp.id order by a.created_at desc limit 1)
  from reports rp where rp.reported_user = auth.uid() and rp.status = 'actioned'
  order by 5 desc
$$;

-- =================================================================================================
-- Online friends (for the community home) and recommended guilds.
-- =================================================================================================
create or replace function public.online_friends() returns table (id uuid, name text, crest jsonb, last_active timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.crest, p.last_active from friendships f join profiles p on p.id = case when f.user_a = auth.uid() then f.user_b else f.user_a end
  where auth.uid() in (f.user_a, f.user_b) and f.status = 'accepted' and p.show_online and p.last_active > now() - interval '5 minutes'
  order by p.last_active desc
$$;

-- =================================================================================================
-- Grants: signed-in only. Internal helpers stay private.
-- =================================================================================================
do $$ declare f text; begin
  foreach f in array array['my_profile()','heartbeat()','notifications_mark_read(bigint[])','my_notifications(int)','friend_request(uuid)','friend_remove(uuid)','unblock_player(uuid)','my_blocks()',
    'guild_invite(uuid)','guild_request_join(uuid,text)','guild_respond_request(uuid,uuid,boolean)','guild_join_requests(uuid)','server_stats()','room_members(text,int)',
    'post_activity(text,text,jsonb,text)','post_create(text,text,text,text[],bigint,jsonb)','feed(text,timestamptz,int,bigint)','activity_comments_for(bigint)',
    'register_device(uuid,text,text)','revoke_device(uuid)','my_devices()','conversation_devices(uuid)','device_key(uuid)',
    'dm_edit(bigint,jsonb)','dm_delete(bigint)','dm_mark(uuid,boolean)','dm_accept(uuid)','dm_receipts(uuid)','dm_start(uuid)','dm_group(text,uuid[])',
    'group_update(uuid,text,text,text)','group_add(uuid,uuid)','group_remove(uuid,uuid)','group_set_role(uuid,uuid,text)','group_leave(uuid)','group_pin(uuid,bigint,boolean)',
    'conversation_info(uuid)','conversation_people(uuid)','dm_inbox()','my_friends()','player_card(uuid)','leaderboard(text,text,int)',
    'event_join(text,boolean)','event_progress(text)','event_claim(text)','event_invite(text,uuid)','my_badges(uuid)',
    'report_content(text,bigint,uuid,text,text)','mod_queue(text)','mod_resolve(bigint,text,text)','mod_restrict(uuid,text,int,text)','mod_lift(bigint)','admin_set_role(uuid,text)',
    'appeal_create(bigint,bigint,text)','mod_decide_appeal(bigint,boolean,text)','mod_appeals()','my_moderation()','online_friends()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['is_mod(uuid)','is_restricted(uuid,text[])','account_age(uuid)','guard_public_post(text,text[])','visible_last_active(uuid)','member_role(uuid,uuid)',
    'can_read_dm(uuid,timestamptz)','in_conversation_text(text)','realtime_topic_allowed(text)','event_days(uuid,text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f); -- needed inside RLS policies
  end loop;
end $$;

alter publication supabase_realtime add table public.notifications;
alter publication supabase_realtime add table public.community_reactions;
alter publication supabase_realtime add table public.dm_reactions;

-- Appearance & Grooming server (open to everyone like the other interest servers).
create or replace function public.community_min_xp(cid text) returns int language sql immutable as $$
  select case cid when 'camp' then 0 when 'rise' then 500 when 'hall' then 1500 when 'den' then 3500
    when 'circle' then 7000 when 'masters' then 12000 when 'legends' then 20000
    when 'advanced' then 7000
    when 'global' then 0 when 'fitness' then 0 when 'gym' then 0 when 'calisthenics' then 0 when 'discipline' then 0
    when 'intelligence' then 0 when 'productivity' then 0 when 'business' then 0 when 'confidence' then 0
    when 'spiritual' then 0 when 'winter-arc' then 0 when 'beginners' then 0 when 'appearance' then 0
    else 2147483647 end
$$;
