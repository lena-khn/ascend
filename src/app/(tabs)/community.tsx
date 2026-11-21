import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Card, Input, Row, Screen, SectionHeader, tap, Txt } from '@/components/ui';
import { ServerList } from '@/components/server-list';
import { LeagueBadge, Loading, PlayerAvatar, Podium, SignedIn } from '@/components/social';
import { prettyDate } from '@/lib/dates';
import { ago, fetchBoard, fetchEvents, fetchFeed, fetchFriends, fetchInbox, fetchMyLeague, fetchMyPlace, leagueById, postActivity, react, season, useLoad, type Activity } from '@/lib/social';
import { colors, radius } from '@/theme';

const REACTIONS = [{ id: 'fire', e: '🔥' }, { id: 'strong', e: '💪' }, { id: 'clap', e: '👏' }, { id: 'heart', e: '❤️' }] as const;

/** The multiplayer world: season, top players, friends, guilds, servers, events, messages. */
export default function Community() {
  return (
    <Screen tabs>
      <View style={{ alignItems: 'center', gap: 4, paddingVertical: 6 }}>
        <Txt v="bodyS" color={colors.textSecondary}>Season · {season().name}</Txt>
        <Txt v="displayL" center style={{ fontSize: 28, lineHeight: 34 }}>Level up together.</Txt>
      </View>
      <SignedIn>{(me) => <World me={me} />}</SignedIn>
    </Screen>
  );
}

function World({ me }: { me: string }) {
  const sz = season();
  const league = useLoad(() => fetchMyLeague(me), [me]);
  const place = useLoad(() => fetchMyPlace('league', 'season'), [me]);
  const top = useLoad(() => fetchBoard('global', 'week', 3), []);
  const feed = useLoad(() => fetchFeed(20), []);
  const friends = useLoad(fetchFriends, [me]);
  const inbox = useLoad(fetchInbox, [me]);
  const events = useLoad(fetchEvents, []);
  const [post, setPost] = useState('');
  const l = leagueById(league.data);
  const unread = (inbox.data ?? []).reduce((a, r) => a + r.unread, 0) + (inbox.data ?? []).filter((r) => r.status === 'request').length;
  const pending = (friends.data ?? []).filter((f) => f.status === 'pending' && f.incoming).length;
  const today = new Date().toISOString().slice(0, 10);
  const liveEvents = (events.data?.events ?? []).filter((e) => e.ends >= today).slice(0, 3);

  const tiles: { icon: IconName; label: string; href: string; badge?: number }[] = [
    { icon: 'trophy', label: 'Rankings', href: '/leaderboard' },
    { icon: 'shield', label: 'Guilds', href: '/guilds' },
    { icon: 'users', label: 'Friends', href: '/friends', badge: pending },
    { icon: 'message', label: 'Messages', href: '/messages', badge: unread },
    { icon: 'flag', label: 'Events', href: '/events' },
    { icon: 'globe', label: 'Servers', href: '/servers' },
  ];

  return (
    <>
      {/* Where you stand */}
      <Card onPress={() => router.push('/leaderboard')} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, borderColor: l.color }}>
        <LeagueBadge id={l.id} size={48} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="headingM" color={l.color}>{l.name} League</Txt>
          <Txt v="bodyS" color={colors.textSecondary}>{place.data ? `#${place.data.place} of ${place.data.players} · ${place.data.xp.toLocaleString('en-US')} XP` : 'Complete a mission to get placed'}</Txt>
          <Txt v="caption" color={colors.textTertiary}>{sz.daysLeft} days {sz.hoursLeft} h left in the season</Txt>
        </View>
        <Icon name="chevR" size={16} color={colors.textTertiary} />
      </Card>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>
        {tiles.map((t) => (
          <Pressable key={t.label} onPress={() => { tap(); router.push(t.href as never); }} style={{ width: '31.5%', paddingVertical: 14, alignItems: 'center', gap: 6, borderRadius: radius.lg, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
            <Icon name={t.icon} size={22} color={colors.accentLight} />
            <Txt v="bodyS">{t.label}</Txt>
            {!!t.badge && <View style={{ position: 'absolute', top: 8, right: 10, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}><Txt v="caption" color={colors.textOnAccent}>{t.badge}</Txt></View>}
          </Pressable>
        ))}
      </View>

      <SectionHeader title="Top this week" action="Rankings" onAction={() => router.push('/leaderboard')} />
      {top.loading ? <Loading /> : (top.data ?? []).length ? <Podium rows={top.data!} me={me} /> : <Txt v="bodyS" color={colors.textTertiary}>No one has earned XP this week yet. Be first.</Txt>}

      <SectionHeader title="Friends activity" action="Friends" onAction={() => router.push('/friends')} />
      <Card>
        <Input label="Share an update with friends" value={post} onChangeText={setPost} placeholder="Finished week 2 of my program…" />
        <Pressable disabled={!post.trim()} onPress={async () => { await postActivity('post', post.trim()); setPost(''); feed.reload(); }} style={{ alignSelf: 'flex-end', paddingHorizontal: 16, height: 36, borderRadius: radius.pill, backgroundColor: post.trim() ? colors.accent : colors.bgElevated, justifyContent: 'center' }}>
          <Txt v="bodyS" color={post.trim() ? colors.textOnAccent : colors.textTertiary}>Post</Txt>
        </Pressable>
      </Card>
      {feed.loading ? <Loading /> : (feed.data ?? []).length === 0 ? <Txt v="bodyS" color={colors.textTertiary}>Nothing yet. Add friends, and their level-ups, boss wins and achievements show up here.</Txt> : (
        <View style={{ gap: 8 }}>{feed.data!.map((a) => <FeedItem key={a.id} a={a} me={me} onChange={feed.reload} />)}</View>
      )}

      <SectionHeader title="Events" action="All" onAction={() => router.push('/events' as never)} />
      {liveEvents.map((e) => (
        <Card key={e.id} onPress={() => router.push(`/event/${e.id}` as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Icon name={e.kind === 'guild' ? 'swords' : 'flag'} size={20} color={colors.accentLight} />
          <View style={{ flex: 1 }}><Txt v="headingS">{e.title}</Txt><Txt v="caption" color={colors.textTertiary}>{today < e.starts ? `Starts ${prettyDate(e.starts)}` : `Ends ${prettyDate(e.ends)}`} · {events.data?.counts[e.id] ?? 0} joined</Txt></View>
          <Icon name="chevR" size={16} color={colors.textTertiary} />
        </Card>
      ))}

      <SectionHeader title="Servers" action="All" onAction={() => router.push('/servers' as never)} />
      <ServerList me={me} limit={4} />
      <Txt v="caption" color={colors.textTertiary} center>Only real players appear here. Private tasks and spiritual activity are never shared.</Txt>
    </>
  );
}

function FeedItem({ a, me, onChange }: { a: Activity; me: string; onChange: () => void }) {
  const mine = a.reactions.find((r) => r.user_id === me)?.emoji;
  const icon: IconName = a.kind === 'level' ? 'bolt' : a.kind === 'rank' ? 'crown' : a.kind === 'boss' ? 'swords' : a.kind === 'achievement' ? 'star' : a.kind === 'missions_done' ? 'check' : 'message';
  return (
    <Card>
      <Row gap={10}>
        <Pressable onPress={() => router.push(`/player/${a.user_id}` as never)}><PlayerAvatar name={a.name ?? 'P'} size={36} /></Pressable>
        <View style={{ flex: 1 }}><Txt v="bodyMStrong">{a.user_id === me ? 'You' : a.name}</Txt><Txt v="caption" color={colors.textTertiary}>{ago(a.created_at)}</Txt></View>
        <Icon name={icon} size={16} color={colors.accentLight} />
      </Row>
      <Txt v="bodyM">{a.body}</Txt>
      <Row gap={14}>
        {REACTIONS.map((r) => {
          const n = a.reactions.filter((x) => x.emoji === r.id).length;
          return (
            <Pressable key={r.id} hitSlop={6} onPress={async () => { tap(); await react(me, a.id, mine === r.id ? null : r.id); onChange(); }}>
              <Txt v="bodyS" style={{ opacity: mine === r.id ? 1 : 0.55 }}>{r.e}{n ? ` ${n}` : ''}</Txt>
            </Pressable>
          );
        })}
        <View style={{ flex: 1 }} />
        <Pressable onPress={() => router.push(`/activity/${a.id}` as never)}><Row gap={4}><Icon name="message" size={14} color={colors.textTertiary} /><Txt v="caption" color={colors.textTertiary}>{a.comments}</Txt></Row></Pressable>
      </Row>
    </Card>
  );
}
