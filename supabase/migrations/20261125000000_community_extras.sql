-- Community extras:
--   * Push notifications when the app is closed (Expo push tokens + queue drained by the `push` Edge Function).
--     Message pushes never contain message text, sender names or group names.
--   * Profile pictures (private bucket, visible only where the profile is visible) and group pictures.
--   * Video posts.
--   * User-created servers (public or private) with channels, roles, join requests, kicks/bans.
--   * Ranking-change alerts ("you moved up", "a friend passed you").
--   * End-to-end encrypted progress backups (key wrapped by the user's backup passphrase).
--   * Admin tool to purge pre-encryption plaintext direct messages.

-- =================================================================================================
-- Notification kinds used below
-- =================================================================================================
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in ('friend_request', 'friend_accept', 'guild_invite', 'guild_request', 'comment', 'reply', 'reaction',
  'mention', 'group_added', 'challenge_invite', 'challenge_complete', 'moderation', 'appeal', 'follow', 'server_request', 'server_accept', 'rank_up', 'rank_passed'));

-- =================================================================================================
-- Push notifications
-- =================================================================================================
alter table public.profiles add column if not exists push_enabled boolean not null default true;
alter table public.profiles add column if not exists push_messages boolean not null default true;
grant insert (push_enabled, push_messages), update (push_enabled, push_messages) on public.profiles to authenticated;
alter table public.profiles add column if not exists avatar_path text;

drop function if exists public.my_profile();
create or replace function public.my_profile() returns table (id uuid, name text, username text, country text, bio text, private_profile boolean, share_stats boolean,
  dm_policy text, show_online boolean, read_receipts boolean, typing_indicators boolean, interests text[], notify_prefs jsonb, role text, push_enabled boolean, push_messages boolean, avatar_path text)
language sql stable security definer set search_path = public as $$
  select id, name, username, country, bio, private_profile, share_stats, dm_policy, show_online, read_receipts, typing_indicators, interests, notify_prefs, role, push_enabled, push_messages, avatar_path
  from profiles where id = auth.uid()
$$;

create table if not exists public.push_tokens (
  token text primary key check (token ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$'),
  user_id uuid not null references auth.users on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user_idx on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;
create policy "see my push tokens" on public.push_tokens for select using (auth.uid() = user_id);
revoke insert, update, delete on public.push_tokens from authenticated, anon;

-- A token belongs to whoever signed in on that phone most recently (shared phones switch owner).
create or replace function public.register_push_token(p_token text, p_platform text) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into push_tokens (token, user_id, platform) values (p_token, auth.uid(), p_platform)
    on conflict (token) do update set user_id = auth.uid(), platform = excluded.platform, updated_at = now();
  delete from push_tokens where token in (select token from push_tokens where user_id = auth.uid() order by updated_at desc offset 10);
end $$;

create or replace function public.unregister_push_token(p_token text) returns void language sql security definer set search_path = public as $$
  delete from push_tokens where token = p_token and user_id = auth.uid()
$$;

-- Outbox drained by the Edge Function (service role only; no client access at all).
create table if not exists public.push_queue (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  title text not null,
  body text not null,
  data jsonb not null default '{}'::jsonb,
  collapse text,                -- one pending push per (user, collapse key)
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  attempts int not null default 0
);
create index if not exists push_queue_pending_idx on public.push_queue (id) where attempts < 5;
create unique index if not exists push_queue_collapse_idx on public.push_queue (user_id, collapse) where collapse is not null and claimed_at is null;
alter table public.push_queue enable row level security;
revoke all on public.push_queue from authenticated, anon;

-- Private settings for calling the Edge Function (not exposed through the API).
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.app_config (key text primary key, value text not null);

create or replace function public.push_enqueue(p_user uuid, p_title text, p_body text, p_data jsonb, p_collapse text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce((select push_enabled from profiles where id = p_user), false) then return; end if;
  if not exists (select 1 from push_tokens where user_id = p_user) then return; end if;
  insert into push_queue (user_id, title, body, data, collapse) values (p_user, left(p_title, 80), left(p_body, 160), coalesce(p_data, '{}'::jsonb), p_collapse)
    on conflict (user_id, collapse) where collapse is not null and claimed_at is null do nothing;
end $$;
revoke all on function public.push_enqueue(uuid, text, text, jsonb, text) from public, anon, authenticated;

-- What a community notification says on the lock screen.
create or replace function public.push_text(n notifications) returns text[] language sql stable security definer set search_path = public as $$
  select array[
    case n.kind
      when 'friend_request' then 'New friend request' when 'friend_accept' then 'Friend request accepted' when 'guild_invite' then 'Guild invitation'
      when 'guild_request' then 'Guild join request' when 'comment' then 'New comment' when 'reply' then 'New reply' when 'reaction' then 'New reaction'
      when 'mention' then 'You were mentioned' when 'group_added' then 'Added to a group' when 'challenge_invite' then 'Challenge invitation'
      when 'challenge_complete' then 'Challenge complete' when 'moderation' then 'Account notice' when 'appeal' then 'Appeal update' when 'follow' then 'New follower'
      when 'server_request' then 'Server join request' when 'server_accept' then 'Welcome to the server' when 'rank_up' then 'You moved up' when 'rank_passed' then 'Someone passed you'
      else 'ASCEND' end,
    case when n.kind in ('moderation', 'appeal') then 'Open ASCEND for details.'
      when n.kind = 'rank_up' then 'You’re now #' || coalesce(n.data ->> 'place', '?') || case when n.data ->> 'scope' = 'friends' then ' among friends this week.' else ' this week.' end
      else coalesce((select name from profiles where id = n.actor_id), 'Someone') || case n.kind
        when 'friend_request' then ' wants to be friends.' when 'friend_accept' then ' accepted your request.' when 'guild_invite' then ' invited you to a guild.'
        when 'guild_request' then ' asked to join your guild.' when 'comment' then ' commented on your post.' when 'reply' then ' replied to you.'
        when 'reaction' then ' reacted to your post.' when 'mention' then ' mentioned you.' when 'group_added' then ' added you to a group chat.'
        when 'challenge_invite' then ' invited you to a challenge.' when 'follow' then ' followed you.' when 'server_request' then ' asked to join your server.'
        when 'server_accept' then ' let you in.' when 'rank_passed' then ' passed you on the weekly friends board.' else '' end end]
$$;
revoke all on function public.push_text(notifications) from public, anon, authenticated;

create or replace function public.trg_notification_push() returns trigger language plpgsql security definer set search_path = public as $$
declare t text[] := push_text(new);
begin
  perform push_enqueue(new.user_id, t[1], t[2], jsonb_build_object('kind', new.kind, 'notification_id', new.id, 'data', new.data), null);
  return new;
end $$;
drop trigger if exists notification_push on public.notifications;
create trigger notification_push after insert on public.notifications for each row execute function public.trg_notification_push();

-- Chat pushes say only "New message" (no sender, group name or text: those would pass through Apple/Google).
create or replace function public.trg_dm_push() returns trigger language plpgsql security definer set search_path = public as $$
declare m record;
begin
  if new.kind = 'system' then return new; end if;
  for m in select cm.user_id, cm.status from conversation_members cm join profiles p on p.id = cm.user_id
           where cm.conversation_id = new.conversation_id and cm.user_id <> new.sender_id and not cm.muted and p.push_messages and not is_blocked(cm.user_id, new.sender_id) loop
    perform push_enqueue(m.user_id, 'ASCEND', case when m.status = 'request' then 'New message request' else 'New message' end,
      jsonb_build_object('kind', 'message', 'conversation_id', new.conversation_id), 'conv:' || new.conversation_id);
  end loop;
  return new;
end $$;
drop trigger if exists dm_push on public.direct_messages;
create trigger dm_push after insert on public.direct_messages for each row execute function public.trg_dm_push();

-- Wake the Edge Function after new pushes are queued (only when pg_net and the URL/secret are configured).
create or replace function public.trg_push_kick() returns trigger language plpgsql security definer set search_path = public, private as $$
declare url text; secret text;
begin
  select value into url from private.app_config where key = 'push_url';
  select value into secret from private.app_config where key = 'push_secret';
  if url is null or secret is null or not exists (select 1 from pg_extension where extname = 'pg_net') then return null; end if;
  execute 'select net.http_post(url := $1, headers := $2, body := $3)' using url, jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', secret), '{}'::jsonb;
  return null;
exception when others then return null; -- never block the original write
end $$;
drop trigger if exists push_kick on public.push_queue;
create trigger push_kick after insert on public.push_queue for each statement execute function public.trg_push_kick();

-- Used by the Edge Function (service role): claim a batch, mark done, drop dead tokens.
create or replace function public.push_claim(p_limit int default 200) returns table (id bigint, title text, body text, data jsonb, tokens text[])
language sql security definer set search_path = public as $$
  with c as (
    update push_queue q set claimed_at = now(), attempts = q.attempts + 1
    where q.id in (select x.id from push_queue x where x.attempts < 5 and (x.claimed_at is null or x.claimed_at < now() - interval '2 minutes') order by x.id limit p_limit for update skip locked)
    returning q.id, q.user_id, q.title, q.body, q.data
  )
  select c.id, c.title, c.body, c.data, array(select t.token from push_tokens t where t.user_id = c.user_id) from c
$$;
create or replace function public.push_done(p_ids bigint[]) returns void language sql security definer set search_path = public as $$
  delete from push_queue where id = any(p_ids)
$$;
create or replace function public.push_drop_token(p_token text) returns void language sql security definer set search_path = public as $$
  delete from push_tokens where token = p_token
$$;
revoke all on function public.push_claim(int) from public, anon, authenticated;
revoke all on function public.push_done(bigint[]) from public, anon, authenticated;
revoke all on function public.push_drop_token(text) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.push_claim(int), public.push_done(bigint[]), public.push_drop_token(text) to service_role;
  end if;
end $$;

-- =================================================================================================
-- Profile and group pictures
-- =================================================================================================
alter table public.profiles add column if not exists avatar_path text;
alter table public.profiles drop constraint if exists profiles_avatar_check;
alter table public.profiles add constraint profiles_avatar_check check (avatar_path is null or avatar_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$');
grant select (avatar_path) on public.profiles to authenticated;

create or replace function public.set_avatar(p_path text) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if is_restricted(auth.uid()) then raise exception 'Your account is restricted right now.'; end if;
  if p_path is not null and p_path !~ ('^' || auth.uid()::text || '/[0-9a-f-]{36}\.(jpg|png|webp)$') then raise exception 'bad image path'; end if;
  update profiles set avatar_path = p_path where id = auth.uid();
end $$;

create or replace function public.mod_clear_avatar(p_user uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_mod(auth.uid()) then raise exception 'moderators only'; end if;
  update profiles set avatar_path = null where id = p_user;
  perform notify(p_user, 'moderation', null, jsonb_build_object('ref', 'avatar-' || now()::date, 'action', 'removed', 'note', 'Profile picture removed'));
end $$;

create or replace function public.can_see_profile(uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles p where p.id = uid and (p.id = auth.uid() or (not p.private_profile and not is_blocked(auth.uid(), p.id))))
$$;
create or replace function public.can_see_profile_text(t text) returns boolean language plpgsql stable security definer set search_path = public as $$
begin return can_see_profile(t::uuid); exception when others then return false; end $$;

do $$ begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
      ('avatars', 'avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;
    -- Group pictures live next to chat files (members-only); videos go into post-media.
    update storage.buckets set allowed_mime_types = array['application/octet-stream', 'image/jpeg', 'image/png', 'image/webp'] where id = 'dm-media';
    update storage.buckets set file_size_limit = 52428800, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime'] where id = 'post-media';
  end if;
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'objects') then
    execute $p$create policy "avatars: owner uploads" on storage.objects for insert to authenticated with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
    execute $p$create policy "avatars: owner deletes" on storage.objects for delete to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
    execute $p$create policy "avatars: visible profiles" on storage.objects for select to authenticated using (bucket_id = 'avatars' and public.can_see_profile_text((storage.foldername(name))[1]))$p$;
  end if;
end $$;

-- =================================================================================================
-- Video posts (one video per post; images and videos share the private post-media bucket)
-- =================================================================================================
create or replace function public.post_create(p_kind text, p_body text, p_visibility text default 'friends', p_media text[] default '{}', p_shared_from bigint default null, p_data jsonb default '{}'::jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare i bigint; m text; videos int := 0;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_kind not in ('post', 'progress', 'question', 'workout', 'learning', 'habit', 'achievement', 'challenge', 'share') then raise exception 'bad kind'; end if;
  if p_visibility not in ('public', 'friends', 'private') then raise exception 'bad visibility'; end if;
  if length(trim(coalesce(p_body, ''))) not between 1 and 500 then raise exception 'Posts are 1–500 characters.'; end if;
  perform guard_public_post(p_body);
  if (select count(*) from activity where user_id = auth.uid() and created_at > now() - interval '1 day') >= 20 then raise exception 'You have posted a lot today. Try again tomorrow.'; end if;
  if cardinality(coalesce(p_media, '{}')) > 4 then raise exception 'Up to 4 photos.'; end if;
  foreach m in array coalesce(p_media, '{}') loop
    if m !~ ('^' || auth.uid()::text || '/[0-9a-f-]{36}\.(jpg|png|webp|mp4|mov)$') then raise exception 'bad media path'; end if;
    if m ~ '\.(mp4|mov)$' then videos := videos + 1; end if;
  end loop;
  if videos > 1 or (videos = 1 and cardinality(p_media) > 1) then raise exception 'A post can have one video, or up to 4 photos.'; end if;
  if p_shared_from is not null and not can_see_activity(p_shared_from) then raise exception 'not allowed'; end if;
  insert into activity (user_id, kind, body, data, visibility, media, shared_from)
    values (auth.uid(), case when p_shared_from is not null then 'share' else p_kind end, trim(p_body), coalesce(p_data, '{}'::jsonb), p_visibility, coalesce(p_media, '{}'), p_shared_from)
    returning id into i;
  return i;
end $$;

-- =================================================================================================
-- User-created servers
-- =================================================================================================
create table if not exists public.servers (
  id text primary key check (id ~ '^u-[a-z0-9]{8}$'),
  name text not null check (length(name) between 3 and 40),
  description text not null default '' check (length(description) <= 280),
  icon text not null default 'globe' check (icon ~ '^[a-z]{2,16}$'),
  color text not null default '#BDBDBD' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  owner uuid not null references auth.users on delete cascade,
  hidden boolean not null default false, -- removed by moderators
  created_at timestamptz not null default now()
);
create table if not exists public.server_channels (
  server_id text not null references public.servers on delete cascade,
  id text not null check (id ~ '^[a-z0-9-]{2,24}$'),
  topic text not null default '' check (length(topic) <= 120),
  position int not null default 0,
  primary key (server_id, id)
);
create table if not exists public.server_requests (
  server_id text not null references public.servers on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  message text not null default '' check (length(message) <= 200),
  created_at timestamptz not null default now(),
  primary key (server_id, user_id)
);
create table if not exists public.server_bans (
  server_id text not null references public.servers on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (server_id, user_id)
);
alter table public.server_members add column if not exists role text not null default 'member';
alter table public.server_members drop constraint if exists server_members_role_check;
alter table public.server_members add constraint server_members_role_check check (role in ('owner', 'admin', 'moderator', 'member'));
alter table public.servers enable row level security;
alter table public.server_channels enable row level security;
alter table public.server_requests enable row level security;
alter table public.server_bans enable row level security;
revoke insert, update, delete on public.servers, public.server_channels, public.server_requests, public.server_bans from authenticated, anon;

create or replace function public.server_role(cid text, uid uuid) returns text language sql stable security definer set search_path = public as $$
  select role from server_members where server_id = cid and user_id = uid
$$;
create or replace function public.server_rank(r text) returns int language sql immutable as $$
  select case r when 'owner' then 4 when 'admin' then 3 when 'moderator' then 2 when 'member' then 1 else 0 end
$$;

create policy "see public or joined servers" on public.servers for select to authenticated using (
  not hidden and (visibility = 'public' or public.server_role(id, auth.uid()) is not null or owner = auth.uid()));
create policy "see channels of visible servers" on public.server_channels for select to authenticated using (
  exists (select 1 from public.servers s where s.id = server_id));
create policy "see own or managed requests" on public.server_requests for select using (
  auth.uid() = user_id or public.server_rank(public.server_role(server_id, auth.uid())) >= 3);

-- Membership rows: join official servers directly; custom servers go through server_join().
drop policy if exists "join servers" on public.server_members;
revoke insert, update on public.server_members from authenticated, anon;
grant insert (server_id, user_id) on public.server_members to authenticated;
create policy "see my memberships" on public.server_members for select using (auth.uid() = user_id);
create policy "join official servers" on public.server_members for insert with check (auth.uid() = user_id and server_id !~ '^u-');
create policy "leave servers" on public.server_members for delete using (auth.uid() = user_id and role <> 'owner');

-- Room access now covers custom servers: read if public or a member; post only as a member.
create or replace function public.can_use_room(cid text) returns boolean language sql stable security definer set search_path = public as $$
  select case
    when cid like 'guild:%' then guild_of(auth.uid())::text = substr(cid, 7)
    when cid like 'event:%' then exists (select 1 from event_participants e where e.event_id = substr(cid, 7) and e.user_id = auth.uid())
    when cid like 'u-%' then exists (select 1 from servers s where s.id = cid and not s.hidden
      and not exists (select 1 from server_bans b where b.server_id = cid and b.user_id = auth.uid())
      and (s.visibility = 'public' or exists (select 1 from server_members m where m.server_id = cid and m.user_id = auth.uid())))
    else lifetime_xp(auth.uid()) >= community_min_xp(cid) end
$$;
create or replace function public.can_post_room(cid text) returns boolean language sql stable security definer set search_path = public as $$
  select case when cid like 'u-%' then can_use_room(cid) and exists (select 1 from server_members m where m.server_id = cid and m.user_id = auth.uid()) else can_use_room(cid) end
$$;
drop policy if exists "post in rooms I can use" on public.community_messages;
create policy "post in rooms I can use" on public.community_messages for insert with check (auth.uid() = user_id and public.can_post_room(community_id));
drop policy if exists "delete own room messages" on public.community_messages;
create policy "delete own room messages" on public.community_messages for delete using (
  auth.uid() = user_id or public.is_mod(auth.uid()) or (community_id like 'u-%' and public.server_rank(public.server_role(community_id, auth.uid())) >= 2));

create or replace function public.server_create(p_name text, p_description text, p_icon text, p_color text, p_visibility text, p_channels text[] default '{}') returns text
language plpgsql security definer set search_path = public as $$
declare sid text; c text; pos int := 0;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if is_restricted(auth.uid()) then raise exception 'Your account is restricted right now.'; end if;
  if (select count(*) from servers where owner = auth.uid()) >= 5 then raise exception 'You can own up to 5 servers.'; end if;
  perform guard_public_post(coalesce(p_name, '') || ' ' || coalesce(p_description, ''));
  sid := 'u-' || substr(md5(gen_random_uuid()::text), 1, 8);
  insert into servers (id, name, description, icon, color, visibility, owner) values (sid, trim(p_name), trim(coalesce(p_description, '')), coalesce(p_icon, 'globe'), coalesce(p_color, '#BDBDBD'), coalesce(p_visibility, 'public'), auth.uid());
  insert into server_members (server_id, user_id, role) values (sid, auth.uid(), 'owner');
  foreach c in array case when cardinality(coalesce(p_channels, '{}')) = 0 then array['general', 'introductions', 'wins', 'questions'] else p_channels end loop
    exit when pos >= 20;
    insert into server_channels (server_id, id, position) values (sid, lower(regexp_replace(trim(c), '[^a-zA-Z0-9-]+', '-', 'g')), pos) on conflict do nothing;
    pos := pos + 1;
  end loop;
  return sid;
end $$;

create or replace function public.server_update(p_server text, p_name text, p_description text, p_icon text, p_color text, p_visibility text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if server_rank(server_role(p_server, auth.uid())) < 3 then raise exception 'Only server admins can do that.'; end if;
  perform guard_public_post(coalesce(p_name, '') || ' ' || coalesce(p_description, ''));
  update servers set name = trim(p_name), description = trim(coalesce(p_description, '')), icon = p_icon, color = p_color, visibility = p_visibility where id = p_server;
end $$;

create or replace function public.server_channel_set(p_server text, p_channel text, p_topic text, p_delete boolean default false) returns void
language plpgsql security definer set search_path = public as $$
begin
  if server_rank(server_role(p_server, auth.uid())) < 3 then raise exception 'Only server admins can do that.'; end if;
  if p_delete then
    if (select count(*) from server_channels where server_id = p_server) <= 1 then raise exception 'A server needs at least one channel.'; end if;
    delete from server_channels where server_id = p_server and id = p_channel;
  else
    if (select count(*) from server_channels where server_id = p_server) >= 20 and not exists (select 1 from server_channels where server_id = p_server and id = p_channel) then raise exception 'Up to 20 channels.'; end if;
    insert into server_channels (server_id, id, topic, position) values (p_server, p_channel, left(coalesce(p_topic, ''), 120), (select coalesce(max(position), 0) + 1 from server_channels where server_id = p_server))
      on conflict (server_id, id) do update set topic = excluded.topic;
  end if;
end $$;

create or replace function public.server_join(p_server text, p_message text default '') returns text language plpgsql security definer set search_path = public as $$
declare s servers; a record;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into s from servers where id = p_server and not hidden;
  if s.id is null then raise exception 'Server not found.'; end if;
  if exists (select 1 from server_bans where server_id = p_server and user_id = auth.uid()) then raise exception 'You can’t join this server.'; end if;
  if server_role(p_server, auth.uid()) is not null then return 'joined'; end if;
  if s.visibility = 'public' then
    insert into server_members (server_id, user_id) values (p_server, auth.uid()) on conflict do nothing;
    return 'joined';
  end if;
  if (select count(*) from server_requests where user_id = auth.uid() and created_at > now() - interval '1 day') >= 20 then raise exception 'too many requests today'; end if;
  insert into server_requests (server_id, user_id, message) values (p_server, auth.uid(), left(coalesce(p_message, ''), 200)) on conflict do nothing;
  for a in select user_id from server_members where server_id = p_server and role in ('owner', 'admin') loop
    perform notify(a.user_id, 'server_request', auth.uid(), jsonb_build_object('ref', p_server, 'server_id', p_server, 'name', s.name));
  end loop;
  return 'requested';
end $$;

create or replace function public.server_respond(p_server text, p_user uuid, p_accept boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if server_rank(server_role(p_server, auth.uid())) < 3 then raise exception 'Only server admins can do that.'; end if;
  if not exists (select 1 from server_requests where server_id = p_server and user_id = p_user) then raise exception 'No such request.'; end if;
  delete from server_requests where server_id = p_server and user_id = p_user;
  if p_accept then
    insert into server_members (server_id, user_id) values (p_server, p_user) on conflict do nothing;
    perform notify(p_user, 'server_accept', auth.uid(), jsonb_build_object('ref', p_server, 'server_id', p_server, 'name', (select name from servers where id = p_server)));
  end if;
end $$;

create or replace function public.server_set_role(p_server text, p_user uuid, p_role text) returns void language plpgsql security definer set search_path = public as $$
declare mine int := server_rank(server_role(p_server, auth.uid())); theirs int := server_rank(server_role(p_server, p_user));
begin
  if theirs = 0 or p_user = auth.uid() or p_role not in ('admin', 'moderator', 'member', 'owner') then raise exception 'not allowed'; end if;
  if p_role = 'owner' then
    if mine < 4 then raise exception 'Only the owner can transfer ownership.'; end if;
    update server_members set role = 'admin' where server_id = p_server and user_id = auth.uid();
    update servers set owner = p_user where id = p_server;
  elsif mine < 3 or theirs >= mine or server_rank(p_role) >= mine then raise exception 'not allowed';
  end if;
  update server_members set role = p_role where server_id = p_server and user_id = p_user;
end $$;

create or replace function public.server_kick(p_server text, p_user uuid, p_ban boolean default false) returns void language plpgsql security definer set search_path = public as $$
declare mine int := server_rank(server_role(p_server, auth.uid())); theirs int := server_rank(server_role(p_server, p_user));
begin
  if mine < 2 or theirs >= mine or p_user = auth.uid() then raise exception 'not allowed'; end if;
  delete from server_members where server_id = p_server and user_id = p_user;
  delete from server_requests where server_id = p_server and user_id = p_user;
  if p_ban then insert into server_bans (server_id, user_id) values (p_server, p_user) on conflict do nothing; end if;
end $$;

create or replace function public.server_leave(p_server text) returns void language plpgsql security definer set search_path = public as $$
declare was text := server_role(p_server, auth.uid()); nxt uuid;
begin
  if was is null then return; end if;
  delete from server_members where server_id = p_server and user_id = auth.uid();
  if was = 'owner' then
    select user_id into nxt from server_members where server_id = p_server order by server_rank(role) desc, joined_at limit 1;
    if nxt is null then delete from servers where id = p_server;
    else update server_members set role = 'owner' where server_id = p_server and user_id = nxt; update servers set owner = nxt where id = p_server; end if;
  end if;
end $$;

create or replace function public.server_delete(p_server text) returns void language plpgsql security definer set search_path = public as $$
begin
  if server_role(p_server, auth.uid()) <> 'owner' then raise exception 'Only the owner can delete the server.'; end if;
  delete from community_messages where community_id = p_server;
  delete from server_members where server_id = p_server;
  delete from servers where id = p_server;
end $$;

create or replace function public.server_info(p_server text) returns table (id text, name text, description text, icon text, color text, visibility text, owner uuid, my_role text,
  members int, channels jsonb, pending int, can_read boolean)
language sql stable security definer set search_path = public as $$
  select s.id, s.name, s.description, s.icon, s.color, s.visibility, s.owner, server_role(s.id, auth.uid()),
    (select count(*)::int from server_members m where m.server_id = s.id),
    coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'topic', c.topic) order by c.position) from server_channels c where c.server_id = s.id), '[]'::jsonb),
    case when server_rank(server_role(s.id, auth.uid())) >= 3 then (select count(*)::int from server_requests r where r.server_id = s.id) else 0 end,
    can_use_room(s.id)
  from servers s where s.id = p_server and not s.hidden and not exists (select 1 from server_bans b where b.server_id = s.id and b.user_id = auth.uid())
$$;

-- Discoverable servers: public ones (search by name) plus servers I'm in.
create or replace function public.server_directory(p_query text default '') returns table (id text, name text, description text, icon text, color text, visibility text, members int, active int, my_role text)
language sql stable security definer set search_path = public as $$
  select s.id, s.name, s.description, s.icon, s.color, s.visibility,
    (select count(*)::int from server_members m where m.server_id = s.id),
    (select count(*)::int from server_members m join profiles p on p.id = m.user_id where m.server_id = s.id and p.show_online and p.last_active > now() - interval '10 minutes'),
    server_role(s.id, auth.uid())
  from servers s
  where not s.hidden and not exists (select 1 from server_bans b where b.server_id = s.id and b.user_id = auth.uid())
    and (server_role(s.id, auth.uid()) is not null or (s.visibility = 'public' and (coalesce(trim(p_query), '') = '' or s.name ilike '%' || trim(p_query) || '%' or s.description ilike '%' || trim(p_query) || '%')))
  order by (server_role(s.id, auth.uid()) is not null) desc, 7 desc, s.created_at desc limit 50
$$;

create or replace function public.server_people(p_server text) returns table (user_id uuid, name text, crest jsonb, role text, last_active timestamptz, requested boolean, message text)
language sql stable security definer set search_path = public as $$
  select m.user_id, p.name, case when p.share_stats then p.crest else '{}'::jsonb end, m.role, visible_last_active(m.user_id), false, null::text
  from server_members m join profiles p on p.id = m.user_id
  where m.server_id = p_server and can_use_room(p_server) and not is_blocked(auth.uid(), m.user_id)
  union all
  select r.user_id, p.name, '{}'::jsonb, null, null, true, r.message from server_requests r join profiles p on p.id = r.user_id
  where r.server_id = p_server and server_rank(server_role(p_server, auth.uid())) >= 3
  order by 6 desc, 4 nulls last
$$;

-- Reporting and moderating servers.
alter table public.reports add column if not exists server_id text references public.servers on delete set null;
create or replace function public.report_server(p_server text, p_reason text) returns void language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from reports where reporter_id = auth.uid() and created_at > now() - interval '1 day') >= 30 then raise exception 'too many reports today'; end if;
  if not exists (select 1 from servers where id = p_server) then raise exception 'not found'; end if;
  insert into reports (reporter_id, reported_user, server_id, reason) values (auth.uid(), (select owner from servers where id = p_server), p_server, p_reason);
end $$;
create or replace function public.mod_hide_server(p_server text, p_hidden boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_mod(auth.uid()) then raise exception 'moderators only'; end if;
  update servers set hidden = p_hidden where id = p_server;
  update reports set status = 'actioned', handled_by = auth.uid(), handled_at = now(), resolution = case when p_hidden then 'Server removed' else 'Server restored' end
    where server_id = p_server and status = 'open';
end $$;

drop function if exists public.mod_queue(text);
create or replace function public.mod_queue(p_status text default 'open') returns table (id bigint, created_at timestamptz, reporter_id uuid, reporter_name text, reported_user uuid, reported_name text,
  kind text, ref bigint, reason text, content text, public_body text, status text, resolution text, reports_on_user int, server_id text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_mod(auth.uid()) then raise exception 'moderators only'; end if;
  return query
    select r.id, r.created_at, r.reporter_id, rp.name, r.reported_user, up.name,
      case when r.server_id is not null then 'server' when r.message_id is not null then 'room_message' when r.activity_id is not null then 'activity' when r.comment_id is not null then 'comment' when r.dm_message_id is not null then 'dm' else 'user' end,
      coalesce(r.message_id, r.activity_id, r.comment_id, r.dm_message_id), r.reason, r.content,
      coalesce((select m.body from community_messages m where m.id = r.message_id), (select a.body from activity a where a.id = r.activity_id), (select c.body from activity_comments c where c.id = r.comment_id),
        (select s.name || ' — ' || s.description from servers s where s.id = r.server_id)),
      r.status, r.resolution, (select count(*)::int from reports x where x.reported_user = r.reported_user and x.created_at > now() - interval '30 days'), r.server_id
    from reports r left join profiles rp on rp.id = r.reporter_id left join profiles up on up.id = r.reported_user
    where r.status = p_status order by r.created_at limit 200;
end $$;

-- =================================================================================================
-- Ranking-change alerts
-- =================================================================================================
create table if not exists public.rank_snapshots (
  user_id uuid primary key references auth.users on delete cascade,
  global_place int,
  friends_order uuid[] not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.rank_snapshots enable row level security;
revoke all on public.rank_snapshots from authenticated, anon;

create or replace function public.week_xp(uid uuid) returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(amount), 0)::int from xp_events where user_id = uid and day >= (now() at time zone 'utc')::date - 6 and source not in ('reflection', 'reset')
$$;

-- Compare a player's weekly standing with their last snapshot; notify them when they climb, and
-- notify friends they overtook (once a day per pair; each person can switch these off).
create or replace function public.rank_check_for(uid uuid, p_global int default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare prev rank_snapshots; mine int := week_xp(uid); gplace int; ord uuid[]; f uuid; today text := ((now() at time zone 'utc')::date)::text;
  my_old int; my_new int; priv boolean;
begin
  select private_profile into priv from profiles where id = uid;
  if priv is null then return null; end if;
  gplace := coalesce(p_global, case when mine > 0 then 1 + (select count(*) from (select x.user_id from xp_events x join profiles p on p.id = x.user_id
    where x.day >= (now() at time zone 'utc')::date - 6 and x.source not in ('reflection', 'reset') and not p.private_profile group by x.user_id having sum(x.amount) > mine) t) end);
  select array_agg(id order by wx desc, id) into ord from (
    select uid as id, mine as wx
    union all select case when fr.user_a = uid then fr.user_b else fr.user_a end, week_xp(case when fr.user_a = uid then fr.user_b else fr.user_a end)
    from friendships fr where uid in (fr.user_a, fr.user_b) and fr.status = 'accepted') t;
  select * into prev from rank_snapshots where user_id = uid;
  if prev.user_id is not null and not priv and mine > 0 then
    -- Climbed on the global board: into the top 10, or up 10+ places.
    if gplace is not null and prev.global_place is not null and gplace < prev.global_place and (gplace <= 10 or prev.global_place - gplace >= 10) then
      perform notify(uid, 'rank_up', null, jsonb_build_object('ref', 'g' || today, 'place', gplace, 'scope', 'global'));
    end if;
    my_old := array_position(prev.friends_order, uid); my_new := array_position(ord, uid);
    if my_old is not null and my_new is not null and my_new < my_old then
      perform notify(uid, 'rank_up', null, jsonb_build_object('ref', 'f' || today, 'place', my_new, 'scope', 'friends'));
      foreach f in array prev.friends_order loop
        if f <> uid and array_position(prev.friends_order, f) < my_old and array_position(ord, f) > my_new then
          perform notify(f, 'rank_passed', uid, jsonb_build_object('ref', 'p' || today || uid::text, 'place', array_position(ord, f)));
        end if;
      end loop;
    end if;
  end if;
  insert into rank_snapshots (user_id, global_place, friends_order, updated_at) values (uid, gplace, coalesce(ord, '{}'), now())
    on conflict (user_id) do update set global_place = excluded.global_place, friends_order = excluded.friends_order, updated_at = now();
  return jsonb_build_object('global_place', gplace, 'friends_place', array_position(ord, uid), 'friends', cardinality(ord));
end $$;
revoke all on function public.rank_check_for(uuid, int) from public, anon, authenticated;

-- Called by the app when it opens (throttled to once per 15 minutes per person).
create or replace function public.rank_check() returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if exists (select 1 from rank_snapshots where user_id = auth.uid() and updated_at > now() - interval '15 minutes') then return null; end if;
  return rank_check_for(auth.uid());
end $$;

-- Hourly sweep for everyone active this week (scheduled with pg_cron when available).
create or replace function public.rank_check_all() returns int language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in
    with board as (
      select x.user_id, sum(x.amount)::int as wx from xp_events x join profiles p on p.id = x.user_id
      where x.day >= (now() at time zone 'utc')::date - 6 and x.source not in ('reflection', 'reset') and not p.private_profile group by x.user_id)
    select b.user_id, (rank() over (order by b.wx desc))::int as place from board b
  loop
    perform rank_check_for(r.user_id, r.place);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.rank_check_all() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $c$select cron.schedule('ascend-rank-alerts', '7 * * * *', 'select public.rank_check_all()')$c$;
  end if;
exception when others then null;
end $$;

-- =================================================================================================
-- End-to-end encrypted progress backups
-- =================================================================================================
alter table public.user_snapshots alter column data drop not null;
alter table public.user_snapshots add column if not exists enc jsonb;
alter table public.user_snapshots drop constraint if exists user_snapshots_content_check;
alter table public.user_snapshots add constraint user_snapshots_content_check check ((data is null) <> (enc is null));

-- The backup key, wrapped (encrypted) with a key derived from the person's backup passphrase on
-- their device (scrypt). The server never sees the passphrase or the unwrapped key.
create table if not exists public.backup_keys (
  user_id uuid primary key references auth.users on delete cascade,
  wrapped text not null check (length(wrapped) between 40 and 200),
  salt text not null check (length(salt) between 16 and 64),
  kdf jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.backup_keys enable row level security;
create policy "own backup key" on public.backup_keys for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- =================================================================================================
-- Admin: erase direct messages stored before end-to-end encryption existed
-- =================================================================================================
create or replace function public.admin_purge_plaintext_dms() returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if (select role from profiles where id = auth.uid()) <> 'admin' then raise exception 'admins only'; end if;
  update direct_messages set body = null, data = '{}'::jsonb, deleted_at = coalesce(deleted_at, now()) where enc is null and kind <> 'system' and body is not null;
  get diagnostics n = row_count;
  return n;
end $$;

-- =================================================================================================
-- Grants
-- =================================================================================================
do $$ declare f text; begin
  foreach f in array array['my_profile()','register_push_token(text,text)','unregister_push_token(text)','set_avatar(text)','mod_clear_avatar(uuid)',
    'post_create(text,text,text,text[],bigint,jsonb)','server_create(text,text,text,text,text,text[])','server_update(text,text,text,text,text,text)',
    'server_channel_set(text,text,text,boolean)','server_join(text,text)','server_respond(text,uuid,boolean)','server_set_role(text,uuid,text)','server_kick(text,uuid,boolean)',
    'server_leave(text)','server_delete(text)','server_info(text)','server_directory(text)','server_people(text)','report_server(text,text)','mod_hide_server(text,boolean)',
    'mod_queue(text)','rank_check()','admin_purge_plaintext_dms()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['server_role(text,uuid)','server_rank(text)','can_post_room(text)','can_see_profile(uuid)','can_see_profile_text(text)','week_xp(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
