import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { PostCard, PostComposer } from '@/components/feed';
import { Icon, type IconName } from '@/components/icon';
import { ChallengeCardView, SharedStreak } from '@/components/challenges';
import { LeagueBadge, Loading, PlayerAvatar, Podium, SignedIn } from '@/components/social';
import { Card, Row, Screen, SectionHeader, tap, Txt } from '@/components/ui';
import { recommendServers, serverById } from '@/data/servers';
import * as ch from '@/lib/challenges';
import * as chat from '@/lib/chat';
import {
  fetchBoard, fetchFeed, fetchFriends, fetchGuildBoard, fetchMyLeague, fetchMyPlace, fetchMyProfile, fetchNotes, fetchOnlineFriends, fetchServerStats,
  leagueById, myServers, season, subscribeNotes, useLoad,
} from '@/lib/social';
import { levelFromXp } from '@/lib/xp';
import { totalXp, useApp } from '@/store/app';
import { colors, radius, tint } from '@/theme';

/** Community home: who's online, live activity, discussions, challenges, rankings, groups. */
export default function Community() {
  return (
    <Screen tabs>
      <SignedIn>{(me) => <Hub me={me} />}</SignedIn>
    </Screen>
  );
}

function Badge({ n }: { n: number }) {
  if (!n) return null;
  return <View style={{ position: 'absolute', top: -4, right: -4, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}><Txt v="caption" color={colors.textOnAccent} style={{ fontSize: 10 }}>{n > 99 ? '99+' : n}</Txt></View>;
}

function Hub({ me }: { me: string }) {
  const sz = season();
  const xp = useApp((s) => totalXp(s));
  const paths = useApp((s) => s.profile.paths);
  const league = useLoad(() => fetchMyLeague(me), [me]);
  const place = useLoad(() => fetchMyPlace('league', 'season'), [me]);
  const top = useLoad(() => fetchBoard('global', 'week', 3), []);
  const live = useLoad(() => fetchFeed('all', null, 4), [me]);
  const trending = useLoad(() => fetchFeed('discover', null, 3), []);
  const friends = useLoad(fetchFriends, [me]);
  const online = useLoad(fetchOnlineFriends, [me]);
  const inbox = useLoad(() => chat.inbox(me), [me]);
  const notes = useLoad(() => fetchNotes(60), [me]);
  const popular = useLoad(() => ch.directory('', '', 'trending'), [me]);
  const guilds = useLoad(fetchGuildBoard, []);
  const joined = useLoad(() => myServers(me), [me]);
  const stats = useLoad(fetchServerStats, []);
  const profile = useLoad(fetchMyProfile, [me]);
  const [liveNotes, setLiveNotes] = useState<number[]>([]);
  const unreadNotes = (notes.data ?? []).filter((n) => !n.read_at).length + liveNotes.filter((id) => !(notes.data ?? []).some((n) => n.id === id)).length;

  useEffect(() => subscribeNotes(me, (n) => setLiveNotes((l) => [...l, n.id])), [me]);
  useEffect(() => chat.liveInbox(me, () => inbox.reload()), [me]); // eslint-disable-line react-hooks/exhaustive-deps
  useFocusEffect(useCallback(() => { notes.reload(); inbox.reload(); online.reload(); }, [])); // eslint-disable-line react-hooks/exhaustive-deps

  const l = leagueById(league.data);
  const unreadDm = (inbox.data ?? []).reduce((a, r) => a + (r.muted ? 0 : r.unread), 0) + (inbox.data ?? []).filter((r) => r.status === 'request').length;
  const pending = (friends.data ?? []).filter((f) => f.status === 'pending' && f.incoming).length;
  const accepted = (friends.data ?? []).filter((f) => f.status === 'accepted');
  const newcomer = !friends.loading && !joined.loading && accepted.length === 0 && (joined.data ?? []).length === 0;
  const recs = recommendServers([...(profile.data?.interests ?? []), ...paths], joined.data ?? [], levelFromXp(xp).level);
  const st = (id: string) => stats.data?.find((x) => x.server_id === id);
  const wins = (live.data ?? []).filter((a) => ['achievement', 'level', 'rank', 'boss', 'habit', 'missions_done'].includes(a.kind));

  const tiles: { icon: IconName; label: string; href: string; badge?: number }[] = [
    { icon: 'globe', label: 'Discover', href: '/feed' },
    { icon: 'message', label: 'Messages', href: '/messages', badge: unreadDm },
    { icon: 'flag', label: 'Challenges', href: '/events' },
    { icon: 'trophy', label: 'Rankings', href: '/leaderboard' },
  ];
  const more: { icon: IconName; label: string; href: string; badge?: number }[] = [
    { icon: 'users', label: 'Friends', href: '/friends', badge: pending },
    { icon: 'shield', label: 'Guilds', href: '/guilds' },
    { icon: 'globe', label: 'Servers', href: '/servers' },
  ];

  return (
    <>
      <Row between style={{ paddingTop: 4 }}>
        <View><Txt v="bodyS" color={colors.textSecondary}>Season · {sz.name}</Txt><Txt v="displayM">Community</Txt></View>
        <Row gap={10}>
          <Pressable accessibilityLabel={`Notifications${unreadNotes ? `, ${unreadNotes} new` : ''}`} onPress={() => { tap(); router.push('/notifications'); }} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}><Icon name="bell" size={20} /><Badge n={unreadNotes} /></Pressable>
          <Pressable accessibilityLabel={`Messages${unreadDm ? `, ${unreadDm} unread` : ''}`} onPress={() => { tap(); router.push('/messages'); }} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}><Icon name="message" size={20} /><Badge n={unreadDm} /></Pressable>
        </Row>
      </Row>

      {newcomer && (
        <Card accent={colors.accent} style={{ gap: 10 }}>
          <Txt v="headingM">Welcome — start here</Txt>
          <Txt v="bodyS" color={colors.textSecondary}>Everyone was new once. Three easy first steps:</Txt>
          {[{ icon: 'sun' as IconName, t: 'Say hi in the Beginner Community', href: '/server/beginners' }, { icon: 'users' as IconName, t: 'Find a friend or accountability partner', href: '/friends' }, { icon: 'flag' as IconName, t: 'Join a live challenge', href: '/events' }].map((x) => (
            <Pressable key={x.t} onPress={() => router.push(x.href as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
              <Icon name={x.icon} size={16} color={colors.accentLight} /><Txt v="bodyMStrong" style={{ flex: 1 }}>{x.t}</Txt><Icon name="chevR" size={14} color={colors.textTertiary} />
            </Pressable>
          ))}
        </Card>
      )}

      <Card onPress={() => router.push('/leaderboard')} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, borderColor: l.color }}>
        <LeagueBadge id={l.id} size={44} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="headingM">{l.name} League</Txt>
          <Txt v="bodyS" color={colors.textSecondary}>{place.data ? `#${place.data.place} of ${place.data.players} · ${place.data.xp.toLocaleString('en-US')} XP` : 'Complete a mission to get placed'}</Txt>
          <Txt v="caption" color={colors.textTertiary}>{sz.daysLeft} d {sz.hoursLeft} h left · ranks come from verified mission XP only</Txt>
        </View>
        <Icon name="chevR" size={16} color={colors.textTertiary} />
      </Card>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>
        {tiles.map((t) => (
          <Pressable key={t.label} accessibilityRole="button" accessibilityLabel={t.label} onPress={() => { tap(); router.push(t.href as never); }} style={{ width: '23.5%', paddingVertical: 14, alignItems: 'center', gap: 6, borderRadius: radius.lg, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
            <View><Icon name={t.icon} size={22} color={colors.accentLight} /><Badge n={t.badge ?? 0} /></View>
            <Txt v="bodyS">{t.label}</Txt>
          </Pressable>
        ))}
      </View>
      <Row gap={8}>
        {more.map((t) => (
          <Pressable key={t.label} accessibilityRole="button" accessibilityLabel={t.label} onPress={() => { tap(); router.push(t.href as never); }} style={{ flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, height: 36, borderRadius: radius.pill, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderSubtle }}>
            <Icon name={t.icon} size={14} color={colors.textSecondary} /><Txt v="bodyS" color={colors.textSecondary}>{t.label}</Txt>{!!t.badge && <Txt v="caption" color={colors.accentLight}>{t.badge}</Txt>}
          </Pressable>
        ))}
      </Row>

      <MyChallenges />

      {/* Friends online */}
      <SectionHeader title="Friends online" action="All friends" onAction={() => router.push('/friends')} />
      {online.loading ? <Loading /> : (online.data ?? []).length === 0 ? (
        <Txt v="bodyS" color={colors.textTertiary}>{accepted.length ? 'None of your friends are online right now.' : 'Add friends to see when they’re around.'}</Txt>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
          {online.data!.map((f) => (
            <Pressable key={f.id} accessibilityLabel={`Message ${f.name}`} onPress={async () => { try { router.push(`/dm/${await chat.startDirect(f.id)}` as never); } catch { router.push(`/player/${f.id}` as never); } }} style={{ alignItems: 'center', gap: 6, width: 64 }}>
              <PlayerAvatar name={f.name} crest={f.crest} size={52} active={f.last_active} userId={f.id} />
              <Txt v="caption" numberOfLines={1}>{f.name}</Txt>
            </Pressable>
          ))}
        </ScrollView>
      )}

      {/* Live activity */}
      <SectionHeader title="Live activity" action="Open feed" onAction={() => router.push('/feed' as never)} />
      <PostComposer me={me} compact onPosted={() => live.reload()} />
      {live.loading ? <Loading /> : (live.data ?? []).length === 0 ? <Txt v="bodyS" color={colors.textTertiary}>Quiet so far. Share what you’re working on — it helps others start too.</Txt>
        : <View style={{ gap: 10 }}>{live.data!.slice(0, 3).map((a) => <PostCard key={a.id} a={a} me={me} onChange={live.reload} />)}</View>}

      {/* Trending discussions */}
      <SectionHeader title="Trending discussions" action="Discover" onAction={() => router.push('/feed' as never)} />
      {trending.loading ? <Loading /> : (trending.data ?? []).length === 0 ? <Txt v="bodyS" color={colors.textTertiary}>No public discussions yet. Ask a question — someone has been where you are.</Txt> : (
        <View style={{ gap: 8 }}>
          {trending.data!.map((a) => (
            <Card key={a.id} onPress={() => router.push(`/activity/${a.id}` as never)} style={{ gap: 6 }}>
              <Row gap={6}><Icon name={a.kind === 'question' ? 'search' : 'flame'} size={13} color={colors.accentLight} /><Txt v="caption" color={colors.textTertiary}>{a.name} · {a.comments} repl{a.comments === 1 ? 'y' : 'ies'}</Txt></Row>
              <Txt v="bodyMStrong" numberOfLines={2}>{a.body}</Txt>
            </Card>
          ))}
        </View>
      )}

      {/* Challenges */}
      <SectionHeader title="Trending challenges" action="Discover" onAction={() => router.push('/events' as never)} />
      {(popular.data ?? []).slice(0, 3).map((c) => <ChallengeCardView key={c.id} c={c} onJoined={popular.reload} />)}
      {popular.data && popular.data.length === 0 && (
        <Card onPress={() => router.push('/event/new' as never)} style={{ gap: 4 }}><Txt v="headingS">Start the first challenge</Txt><Txt v="bodyS" color={colors.textSecondary}>Pick a template, invite friends, keep a shared streak.</Txt></Card>
      )}

      {/* Recent achievements */}
      {wins.length > 0 && (
        <>
          <SectionHeader title="Recent achievements" />
          <View style={{ gap: 6 }}>
            {wins.slice(0, 4).map((a) => (
              <Row key={a.id} gap={10} style={{ padding: 10, borderRadius: radius.lg, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
                <PlayerAvatar name={a.name} crest={a.crest} size={30} hideLevel userId={a.user_id} />
                <Txt v="bodyS" style={{ flex: 1 }} numberOfLines={2}><Txt v="bodyMStrong">{a.user_id === me ? 'You' : a.name}</Txt> {a.body}</Txt>
              </Row>
            ))}
          </View>
        </>
      )}

      {/* Rankings */}
      <SectionHeader title="Top this week" action="Rankings" onAction={() => router.push('/leaderboard')} />
      {top.loading ? <Loading /> : (top.data ?? []).length ? <Podium rows={top.data!} me={me} /> : <Txt v="bodyS" color={colors.textTertiary}>No one has earned XP this week yet. Be first.</Txt>}

      {/* Groups */}
      <SectionHeader title="Recommended for you" action="All servers" onAction={() => router.push('/servers' as never)} />
      <View style={{ gap: 8 }}>
        {recs.map((sv) => (
          <Pressable key={sv.id} onPress={() => router.push(`/server/${sv.id}` as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
            <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: tint(sv.color, 0.2), alignItems: 'center', justifyContent: 'center' }}><Icon name={sv.icon} size={20} color={sv.color} /></View>
            <View style={{ flex: 1 }}><Txt v="bodyMStrong">{sv.name}</Txt><Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{st(sv.id)?.active ? `${st(sv.id)!.active} online · ` : ''}{st(sv.id)?.members ?? 0} members · {sv.blurb}</Txt></View>
            <Icon name="chevR" size={14} color={colors.textTertiary} />
          </Pressable>
        ))}
        {(joined.data ?? []).slice(0, 3).map((id) => serverById(id)).filter(Boolean).map((sv) => (
          <Pressable key={sv!.id} onPress={() => router.push(`/server/${sv!.id}` as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.accent }}>
            <Icon name={sv!.icon} size={20} color={sv!.color} /><Txt v="bodyMStrong" style={{ flex: 1 }}>{sv!.name}</Txt><Txt v="caption" color={colors.accentLight}>Joined</Txt>
          </Pressable>
        ))}
      </View>
      {(guilds.data ?? []).length > 0 && (
        <>
          <SectionHeader title="Active guilds" action="Guilds" onAction={() => router.push('/guilds')} />
          {guilds.data!.slice(0, 3).map((g) => (
            <Card key={g.guild_id} onPress={() => router.push(`/guild/${g.guild_id}` as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: tint(g.color, 0.2), alignItems: 'center', justifyContent: 'center' }}><Icon name={g.emblem as IconName} size={20} color={g.color} /></View>
              <View style={{ flex: 1 }}><Txt v="bodyMStrong">{g.name}</Txt><Txt v="caption" color={colors.textTertiary}>Level {g.level} · {g.members} members · {g.season_xp.toLocaleString('en-US')} season XP</Txt></View>
              <Txt v="hudS" color={colors.textSecondary}>#{g.place}</Txt>
            </Card>
          ))}
        </>
      )}
      <Txt v="caption" color={colors.textTertiary} center>Only real players appear here. Private tasks, journals and spiritual activity are never shared. Premium never affects rankings or reach.</Txt>
    </>
  );
}

/** Your active challenges with their shared streaks, right on the community home. */
function MyChallenges() {
  const mine = useLoad(async () => {
    const active = (await ch.history()).filter((x) => x.state === 'active').slice(0, 3);
    return Promise.all(active.map(async (h) => ({ h, info: await ch.info(h.id).catch(() => null), g: await ch.group(h.id).catch(() => null) })));
  }, []);
  useFocusEffect(useCallback(() => { mine.reload(); }, [])); // eslint-disable-line react-hooks/exhaustive-deps
  if (!(mine.data ?? []).length) return null;
  return (
    <>
      <SectionHeader title="Your challenges" action="All" onAction={() => router.push('/events' as never)} />
      {mine.data!.map(({ h, info, g }) => (
        <Pressable key={h.id} accessibilityRole="button" accessibilityLabel={h.title} onPress={() => router.push(`/event/${h.id}` as never)}>
          {g && info && info.track !== 'xp' && g.members > 1 ? <SharedStreak g={g} title={h.title} rule={ch.ruleText(info)} /> : (
            <Card style={{ gap: 4 }}><Txt v="headingS">{h.title}</Txt><Txt v="caption" color={colors.textTertiary}>{h.done} of {h.required} · streak {h.streak}</Txt></Card>
          )}
        </Pressable>
      ))}
    </>
  );
}
