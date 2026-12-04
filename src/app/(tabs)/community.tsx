import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Hub as ChallengesHub } from '@/components/community/challenges';
import { Groups as GroupsTab } from '@/components/community/groups';
import { People } from '@/components/community/people';
import { CommunityHome } from '@/components/community/home';
import { Inbox } from '@/components/community/messages';
import { Rankings } from '@/components/community/rankings';
import { Icon, type IconName } from '@/components/icon';
import { SignedIn } from '@/components/social';
import { Button, Card, Label, Row, Screen, tap, Txt } from '@/components/ui';
import * as chat from '@/lib/chat';
import { fetchFriends, fetchNotes, subscribeNotes, useLoad } from '@/lib/social';
import { colors, fonts, radius } from '@/theme';
import { track } from '@/lib/telemetry';

// The four tabs people use most, in order. Groups first: that's where the community lives.
const TABS = [
  { id: 'groups', label: 'Groups', icon: 'users' },
  { id: 'challenges', label: 'Challenges', icon: 'flag' },
  { id: 'home', label: 'Feed', icon: 'home' },
  { id: 'messages', label: 'Chats', icon: 'message' },
] as const satisfies readonly { id: string; label: string; icon: IconName }[];
// Reached from the header buttons (and old links): people and rankings.
const EXTRA = [
  { id: 'discover', label: 'People', icon: 'user' },
  { id: 'rankings', label: 'Rankings', icon: 'trophy' },
] as const satisfies readonly { id: string; label: string; icon: IconName }[];
type Section = (typeof TABS)[number]['id'] | (typeof EXTRA)[number]['id'];
const isSection = (s: unknown): s is Section => [...TABS, ...EXTRA].some((x) => x.id === s);

/**
 * Community, simply: four tabs (Groups · Challenges · Feed · Chats) and two header buttons
 * (People, Rankings). Uses the app's one shared login. `?s=groups` (etc.) opens a section directly;
 * old links still work (`?s=discover` is People, `?s=discover&tab=groups` is Groups).
 */
export default function Community() {
  return (
    <Screen tabs>
      <SignedIn>{(me) => <Hub me={me} />}</SignedIn>
    </Screen>
  );
}

function Count({ n }: { n: number }) {
  if (!n) return null;
  return <View style={{ position: 'absolute', top: -5, right: -9, minWidth: 17, height: 17, borderRadius: 9, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderWidth: 1.5, borderColor: colors.bgBase }}><Txt v="caption" color={colors.textOnAccent} style={{ fontSize: 9, lineHeight: 12 }}>{n > 99 ? '99+' : n}</Txt></View>;
}

function Hub({ me }: { me: string }) {
  const params = useLocalSearchParams<{ s?: string; tab?: string }>();
  const section: Section = params.s === 'discover' && params.tab === 'groups' ? 'groups' : isSection(params.s) ? params.s : 'groups';
  const go = (s: Section) => { tap(); track('community_section', { section: s }); router.setParams({ s } as never); };

  // Live badges: unread chats + message requests, incoming friend requests, unread notifications.
  const inbox = useLoad(() => chat.inbox(me), [me]);
  const friends = useLoad(fetchFriends, [me]);
  const notes = useLoad(() => fetchNotes(60), [me]);
  const [liveNotes, setLiveNotes] = useState<number[]>([]);
  useEffect(() => subscribeNotes(me, (n) => { setLiveNotes((l) => (l.includes(n.id) ? l : [...l, n.id])); if (n.kind.startsWith('friend')) friends.reload(); }), [me]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;
    const stop = chat.liveInbox(me, () => { if (t) clearTimeout(t); t = setTimeout(() => inbox.reload(), 400); });
    return () => { stop(); if (t) clearTimeout(t); };
  }, [me]); // eslint-disable-line react-hooks/exhaustive-deps
  useFocusEffect(useCallback(() => { inbox.reload(); friends.reload(); notes.reload(); setLiveNotes([]); }, [])); // eslint-disable-line react-hooks/exhaustive-deps

  const unreadDm = (inbox.data ?? []).reduce((a, r) => a + (r.muted || r.status !== 'active' ? 0 : r.unread), 0) + (inbox.data ?? []).filter((r) => r.status === 'request').length;
  const requests = (friends.data ?? []).filter((f) => f.status === 'pending' && f.incoming).length;
  const unreadNotes = (notes.data ?? []).filter((n) => !n.read_at).length + liveNotes.filter((id) => !(notes.data ?? []).some((n) => n.id === id)).length;
  const badge: Partial<Record<Section, number>> = { messages: unreadDm };
  const extra = EXTRA.find((x) => x.id === section);
  const headBtn = { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' } as const;

  return (
    <>
      <Row between style={{ paddingTop: 4 }}>
        <Txt v="displayM" numberOfLines={1} style={{ flexShrink: 1 }}>Community</Txt>
        <Row gap={8} style={{ flexShrink: 0 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={`People and friends${requests ? `, ${requests} friend request${requests === 1 ? '' : 's'}` : ''}`} onPress={() => go('discover')} style={[headBtn, section === 'discover' && { backgroundColor: colors.accent }]}>
            <Icon name="user" size={19} color={section === 'discover' ? colors.textOnAccent : colors.textPrimary} /><View style={{ position: 'absolute', top: 6, right: 6 }}><Count n={requests} /></View>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Rankings" onPress={() => go('rankings')} style={[headBtn, section === 'rankings' && { backgroundColor: colors.accent }]}>
            <Icon name="trophy" size={19} color={section === 'rankings' ? colors.textOnAccent : colors.textPrimary} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Notifications${unreadNotes ? `, ${unreadNotes} new` : ''}`} onPress={() => { tap(); router.push('/notifications'); }} style={headBtn}>
            <Icon name="bell" size={20} /><View style={{ position: 'absolute', top: 6, right: 6 }}><Count n={unreadNotes} /></View>
          </Pressable>
        </Row>
      </Row>

      <View accessibilityRole="tablist" style={{ flexDirection: 'row', padding: 4, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
        {TABS.map((s) => {
          const on = s.id === section;
          return (
            <Pressable key={s.id} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={`${s.label}${badge[s.id] ? `, ${badge[s.id]} new` : ''}`} onPress={() => go(s.id)}
              style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 44, paddingHorizontal: 2, borderRadius: radius.lg, backgroundColor: on ? colors.accent : 'transparent' }}>
              <View>
                <Label v="bodyS" color={on ? colors.textOnAccent : colors.textSecondary} allowFontScaling={false} numberOfLines={1} style={{ fontSize: 13.5, fontFamily: on ? fonts.semibold : fonts.medium }}>{s.label}</Label>
                <Count n={badge[s.id] ?? 0} />
              </View>
            </Pressable>
          );
        })}
      </View>

      {/* People and Rankings open from the header; say where you are and how to get back. */}
      {extra && (
        <Row between>
          <Txt v="headingM">{extra.label}</Txt>
          <Pressable hitSlop={8} onPress={() => go('groups')}><Txt v="bodyS" color={colors.textSecondary}>Back to groups</Txt></Pressable>
        </Row>
      )}

      {section === 'groups' && (
        <>
          <GroupsTab me={me} />
          <Card onPress={() => router.push('/guilds' as never)} style={{ gap: 4 }}>
            <Row gap={8}><Icon name="shield" size={16} color={colors.accentLight} /><Txt v="headingS">Guilds</Txt></Row>
            <Txt v="bodyS" color={colors.textSecondary}>Small teams that climb the season rankings together. Found one or join with an invite.</Txt>
          </Card>
        </>
      )}
      {section === 'challenges' && (
        <>
          <Button label="Create a challenge" icon="plus" kind="secondary" onPress={() => router.push('/event/new' as never)} />
          <ChallengesHub />
        </>
      )}
      {section === 'home' && <CommunityHome me={me} goTo={(x) => go(x === 'discover' ? 'discover' : x)} />}
      {section === 'messages' && (
        <>
          <Pressable accessibilityRole="button" onPress={() => router.push('/security' as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }} hitSlop={6}>
            <Icon name="lock" size={13} color={colors.textTertiary} /><Txt v="caption" color={colors.textTertiary}>Private chats are end-to-end encrypted · how it works</Txt>
          </Pressable>
          <Inbox me={me} />
        </>
      )}
      {section === 'discover' && <People me={me} initialTab={requests ? 'requests' : 'find'} />}
      {section === 'rankings' && <Rankings me={me} />}
    </>
  );
}
