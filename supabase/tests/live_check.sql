-- Live end-to-end check against the real database, run from the Supabase SQL editor.
-- It creates temporary test users, runs real multi-user flows (rooms, mentions, feed, reports,
-- spam rules, automatic mute, challenges, shared streaks, leaderboards, quiet-hour pushes, realtime
-- authorisation) plus a load/timing test with 300 users, then ROLLS EVERYTHING BACK by ending with
-- an error. The error message is the report: {"ok": true/false, ...checks, "ms": timings}.
-- Nothing is kept: no users, messages, notifications or pushes survive the run.
do $live$
declare
  r jsonb := '{}'::jsonb;
  ms jsonb := '{}'::jsonb;
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid();
  d uuid := gen_random_uuid(); troll uuid := gen_random_uuid(); newbie uuid := gen_random_uuid();
  ev text; ev_load text; msg text; n int; mid bigint; t0 timestamptz; x record; ok boolean := true; k text; v jsonb;
  crowd uuid[] := '{}';
begin
  -- ---- test users (rolled back at the end) ----
  insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  select '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', 'livecheck-' || u.id || '@example.invalid', jsonb_build_object('name', u.nm), now(), now()
  from (values (a, 'LC Ana'), (b, 'LC Ben'), (c, 'LC Cal'), (d, 'LC Dee'), (troll, 'LC Troll'), (newbie, 'LC New')) u(id, nm);
  update profiles set created_at = now() - interval '30 days' where id in (a, b, c, d, troll);
  -- Creating challenges unlocks at 2,500 XP; give the creators past XP (rolled back with everything else).
  insert into xp_events (user_id, day, amount, label, source, ref) select u, utc_today() - 40, 300, 'Live check', 'habit', 'lc:' || g from unnest(array[a, d]) u, generate_series(1, 9) g;
  update profiles set username = 'lcben' || substr(replace(b::text, '-', ''), 1, 8) where id = b;
  r := r || jsonb_build_object('profiles_created', (select count(*) = 6 from profiles where id in (a, b, c, d, troll, newbie)));

  -- ---- friends ----
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true);
  perform friend_request(b);
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  perform friend_respond(a, true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform friend_request(c);
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  perform friend_respond(a, true);
  perform set_config('role', 'none', true);
  r := r || jsonb_build_object('friendship', exists (select 1 from friendships where status = 'accepted' and ((user_a = least(a, b) and user_b = greatest(a, b)) or (user_a = a and user_b = b) or (user_a = b and user_b = a))));

  -- ---- room message with a mention ----
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true);
  insert into community_messages (community_id, channel, user_id, body) values ('global', 'off-topic', a, 'live check hello @' || (select username from profiles where id = b)) returning id into mid;
  perform set_config('role', 'none', true);
  r := r || jsonb_build_object('room_message', mid is not null, 'mention_notified', exists (select 1 from notifications where user_id = b and kind = 'mention'));

  -- ---- RLS: B cannot post as A, anon cannot read profiles' private columns ----
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true);
    insert into community_messages (community_id, channel, user_id, body) values ('global', 'off-topic', a, 'impersonation');
    msg := 'ALLOWED';
  exception when others then msg := sqlerrm; end;
  perform set_config('role', 'none', true);
  r := r || jsonb_build_object('cannot_impersonate', msg <> 'ALLOWED');
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true);
    perform notify_prefs from profiles where id = a;
    msg := 'ALLOWED';
  exception when others then msg := sqlerrm; end;
  perform set_config('role', 'none', true);
  r := r || jsonb_build_object('private_columns_hidden', msg <> 'ALLOWED');

  -- ---- feed post, comment from a friend, notification ----
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true);
  mid := post_activity('post', 'Live check: finished my morning routine', '{}'::jsonb, 'friends');
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  insert into activity_comments (activity_id, user_id, body) values (mid, b, 'Nice one!');
  r := r || jsonb_build_object('friend_sees_post', exists (select 1 from feed('all', null, 30, null) f where f.id = mid));
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  r := r || jsonb_build_object('stranger_cannot_see_friends_post', not exists (select 1 from activity where id = mid));
  perform set_config('role', 'none', true);
  r := r || jsonb_build_object('comment_notified', exists (select 1 from notifications where user_id = a and kind = 'comment'));

  -- ---- edits: only the author, and it's marked edited ----
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true);
  perform post_edit(mid, 'Live check: finished my morning routine (edited)');
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  begin perform post_edit(mid, 'not mine'); msg := 'ALLOWED'; exception when others then msg := sqlerrm; end;
  perform set_config('role', 'none', true);
  r := r || jsonb_build_object('edit_own_post', (select body like '%(edited)' and edited_at is not null from activity where id = mid), 'cannot_edit_others_post', msg <> 'ALLOWED');

  -- ---- spam rules ----
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', newbie, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true);
    insert into community_messages (community_id, channel, user_id, body) values ('global', 'off-topic', newbie, 'join https://t.me/x');
    msg := 'ALLOWED';
  exception when others then msg := sqlerrm; end;
  perform set_config('role', 'none', true);
  r := r || jsonb_build_object('new_account_link_blocked', msg <> 'ALLOWED');
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true);
    insert into community_messages (community_id, channel, user_id, body) values ('global', 'off-topic', c, 'crypto giveaway, double your bitcoin');
    msg := 'ALLOWED';
  exception when others then msg := sqlerrm; end;
  perform set_config('role', 'none', true);
  r := r || jsonb_build_object('scam_phrase_blocked', msg like '%spam%');

  -- ---- reports → automatic 24h mute (5 established reporters) ----
  perform set_config('request.jwt.claims', json_build_object('sub', troll, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true);
  insert into community_messages (community_id, channel, user_id, body) values ('global', 'off-topic', troll, 'live check rude message') returning id into mid;
  perform set_config('role', 'none', true);
  for n in 1..5 loop
    crowd := crowd || gen_random_uuid();
  end loop;
  insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
    select '00000000-0000-0000-0000-000000000000', u, 'authenticated', 'authenticated', 'livecheck-' || u || '@example.invalid', '{"name":"LC Reporter"}', now(), now() from unnest(crowd) u;
  update profiles set created_at = now() - interval '30 days' where id = any(crowd);
  foreach k in array (select array_agg(u::text) from unnest(crowd) u) loop
    perform set_config('request.jwt.claims', json_build_object('sub', k, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true);
    perform report_content('room_message', mid, null, 'harassment');
    perform set_config('role', 'none', true);
  end loop;
  r := r || jsonb_build_object('auto_hidden_after_3_reports', (select hidden from community_messages where id = mid),
                               'auto_muted_after_5_reports', is_restricted(troll, array['mute']));

  -- ---- challenge: create, join, check in, board, shared streak ----
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true);
  ev := challenge_create(jsonb_build_object('title', 'Live check challenge ' || substr(a::text, 1, 6), 'description', 'temporary', 'category', 'discipline', 'required_days', 7, 'visibility', 'invite'));
  perform event_invite(ev, b); perform event_invite(ev, c);
  foreach k in array array[b::text, c::text] loop
    perform set_config('request.jwt.claims', json_build_object('sub', k, 'role', 'authenticated')::text, true);
    perform event_join(ev, true);
  end loop;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  r := r || jsonb_build_object('checkin', challenge_checkin(ev, utc_today(), 0, '', null) = 'valid');
  begin perform challenge_checkin(ev, utc_today(), 0, '', null); msg := 'ALLOWED'; exception when others then msg := sqlerrm; end;
  r := r || jsonb_build_object('no_double_checkin', msg <> 'ALLOWED');
  begin perform challenge_checkin(ev, utc_today() - 5, 0, '', null); msg := 'ALLOWED'; exception when others then msg := sqlerrm; end;
  r := r || jsonb_build_object('no_backdating', msg <> 'ALLOWED');
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  perform challenge_checkin(ev, utc_today(), 0, '', null); -- 2 of 3 done: the group is one away
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select * into x from challenge_board(ev, 'overall') where user_id = b;
  r := r || jsonb_build_object('board_has_checkin', coalesce(x.done, 0) = 1 and x.today_done);
  select * into x from challenge_group(ev, null);
  r := r || jsonb_build_object('shared_streak_counts', x.members = 3 and x.done_now = 2 and x.needed_now = 3);
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  r := r || jsonb_build_object('private_challenge_hidden_from_stranger', not exists (select 1 from challenge_directory('Live check challenge', '', 'all')));
  perform set_config('role', 'none', true);
  r := r || jsonb_build_object('nudge_sent', exists (select 1 from notifications where user_id = a and kind = 'challenge_nudge'));

  -- ---- quiet-hour pushes ----
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true);
  perform register_push_token('ExponentPushToken[livecheck' || substr(replace(c::text, '-', ''), 1, 12) || ']', 'ios');
  update profiles set quiet_start = to_char(now() at time zone 'Asia/Karachi' - interval '1 hour', 'HH24:MI'), quiet_end = to_char(now() at time zone 'Asia/Karachi' + interval '1 hour', 'HH24:MI'), time_zone = 'Asia/Karachi' where id = c;
  perform set_config('role', 'none', true);
  update profiles set push_enabled = true where id = c;
  n := (select count(*) from push_queue where user_id = c);
  perform notify(c, 'challenge_milestone', null, '{"ref":"livecheck"}');
  r := r || jsonb_build_object('quiet_hours_hold_push', (select count(*) from push_queue where user_id = c) = n);
  update profiles set quiet_start = null, quiet_end = null where id = c;
  perform notify(c, 'challenge_milestone', null, '{"ref":"livecheck2"}');
  r := r || jsonb_build_object('push_queued_outside_quiet', (select count(*) from push_queue where user_id = c) = n + 1);

  -- ---- realtime: only your own private topics ----
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true);
  r := r || jsonb_build_object('realtime_own_topic', realtime_topic_allowed('rows:' || a || ':inbox'), 'realtime_other_topic_denied', not realtime_topic_allowed('rows:' || b || ':inbox'));
  perform set_config('role', 'none', true);

  -- ---- load: 300 people in one challenge with 20 days of history ----
  for n in 1..300 loop crowd := crowd || gen_random_uuid(); end loop;
  insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
    select '00000000-0000-0000-0000-000000000000', u, 'authenticated', 'authenticated', 'livecheck-' || u || '@example.invalid', '{"name":"LC Load"}', now(), now() from unnest(crowd[6:]) u;
  update profiles set created_at = now() - interval '30 days' where id = any(crowd);
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true);
  ev_load := challenge_create(jsonb_build_object('title', 'Live load check ' || substr(d::text, 1, 6), 'category', 'fitness', 'required_days', 30));
  perform set_config('role', 'none', true);
  update events set starts = utc_today() - 20 where id = ev_load;
  insert into event_participants (event_id, user_id) select ev_load, u from unnest(crowd[6:]) u on conflict do nothing;
  insert into challenge_checkins (event_id, user_id, day)
    select ev_load, u, utc_today() - g from unnest(crowd[6:]) u, generate_series(0, 19) g where random() < 0.8 on conflict do nothing;
  r := r || jsonb_build_object('load_checkins', (select count(*) from challenge_checkins where event_id = ev_load));
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true); perform set_config('role', 'authenticated', true);
  t0 := clock_timestamp(); perform count(*) from challenge_board(ev_load, 'overall'); ms := ms || jsonb_build_object('board_overall_300', round(extract(epoch from clock_timestamp() - t0) * 1000));
  t0 := clock_timestamp(); perform count(*) from challenge_board(ev_load, 'daily'); ms := ms || jsonb_build_object('board_today_300', round(extract(epoch from clock_timestamp() - t0) * 1000));
  t0 := clock_timestamp(); perform * from challenge_group(ev_load, null); ms := ms || jsonb_build_object('shared_streak_300', round(extract(epoch from clock_timestamp() - t0) * 1000));
  t0 := clock_timestamp(); perform count(*) from challenge_directory('', '', 'trending'); ms := ms || jsonb_build_object('directory', round(extract(epoch from clock_timestamp() - t0) * 1000));
  t0 := clock_timestamp(); perform count(*) from my_challenges(); ms := ms || jsonb_build_object('my_challenges', round(extract(epoch from clock_timestamp() - t0) * 1000));
  t0 := clock_timestamp(); perform count(*) from feed('all', null, 30, null); ms := ms || jsonb_build_object('feed', round(extract(epoch from clock_timestamp() - t0) * 1000));
  perform set_config('request.jwt.claims', json_build_object('sub', crowd[10], 'role', 'authenticated')::text, true);
  perform set_config('role', 'none', true);
  delete from challenge_checkins where event_id = ev_load and user_id = crowd[10] and day = utc_today();
  perform set_config('role', 'authenticated', true);
  t0 := clock_timestamp(); perform challenge_checkin(ev_load, utc_today(), 0, '', null);
  ms := ms || jsonb_build_object('checkin_with_300_people', round(extract(epoch from clock_timestamp() - t0) * 1000));
  perform set_config('role', 'none', true);

  for k, v in select * from jsonb_each(r) loop
    if jsonb_typeof(v) = 'boolean' and v = 'false'::jsonb then ok := false; end if;
  end loop;
  raise exception 'LIVECHECK %', jsonb_build_object('ok', ok, 'checks', r, 'ms', ms)::text;
end $live$;
