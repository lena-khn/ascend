-- Edit your own feed posts and comments.
--
-- Posts and comments had no update path at all (only insert/delete), so "edit" was impossible.
-- Clients still get no UPDATE grant on these tables: edits go through the two functions below,
-- which only touch the text, only for the author, and run the same spam/restriction checks as
-- a new post. Posts hidden by moderation can't be edited (to stop "fix after report" evasion),
-- and automatic activity (level-ups, ranks, achievements) can't be rewritten.

alter table public.activity add column if not exists edited_at timestamptz;
alter table public.activity_comments add column if not exists edited_at timestamptz;

create or replace function public.post_edit(p_id bigint, p_body text) returns void
language plpgsql security definer set search_path = public as $$
declare a activity;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into a from activity where id = p_id for update;
  if a.id is null or a.user_id <> auth.uid() then raise exception 'not allowed'; end if;
  if a.hidden then raise exception 'This post is under review and can’t be edited.'; end if;
  if a.kind not in ('post', 'progress', 'question', 'workout', 'learning', 'habit', 'achievement', 'challenge', 'share') then
    raise exception 'Automatic updates can’t be edited.';
  end if;
  if length(trim(coalesce(p_body, ''))) not between 1 and 500 then raise exception 'Posts are 1–500 characters.'; end if;
  if trim(p_body) = a.body then return; end if;
  perform guard_public_post(p_body);
  if (select count(*) from activity where user_id = auth.uid() and edited_at > now() - interval '1 minute') >= 5 then
    raise exception 'Slow down a little.';
  end if;
  -- Also stamped into data so the feed (which returns data) can show "edited" without a new query.
  update activity set body = trim(p_body), edited_at = now(), data = coalesce(data, '{}'::jsonb) || jsonb_build_object('edited_at', now()) where id = p_id;
end $$;

create or replace function public.comment_edit(p_id bigint, p_body text) returns void
language plpgsql security definer set search_path = public as $$
declare c activity_comments;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into c from activity_comments where id = p_id for update;
  if c.id is null or c.user_id <> auth.uid() then raise exception 'not allowed'; end if;
  if c.hidden then raise exception 'This reply is under review and can’t be edited.'; end if;
  if length(trim(coalesce(p_body, ''))) not between 1 and 500 then raise exception 'Replies are 1–500 characters.'; end if;
  if trim(p_body) = c.body then return; end if;
  perform guard_public_post(p_body);
  update activity_comments set body = trim(p_body), edited_at = now() where id = p_id;
end $$;

revoke all on function public.post_edit(bigint, text) from public, anon;
revoke all on function public.comment_edit(bigint, text) from public, anon;
grant execute on function public.post_edit(bigint, text) to authenticated;
grant execute on function public.comment_edit(bigint, text) to authenticated;

-- Replies now say when they were edited.
drop function if exists public.activity_comments_for(bigint);
create function public.activity_comments_for(p_activity bigint)
returns table (id bigint, user_id uuid, name text, body text, parent_id bigint, created_at timestamptz, edited_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.id, c.user_id, p.name, c.body, c.parent_id, c.created_at, c.edited_at from activity_comments c join profiles p on p.id = c.user_id
  where c.activity_id = p_activity and can_see_activity(p_activity) and (not c.hidden or c.user_id = auth.uid()) and not is_blocked(auth.uid(), c.user_id)
  order by c.created_at
$$;
revoke all on function public.activity_comments_for(bigint) from public, anon;
grant execute on function public.activity_comments_for(bigint) to authenticated;
