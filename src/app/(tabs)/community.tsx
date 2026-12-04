import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Hub as ChallengesHub } from '@/components/community/challenges';
import { Discover } from '@/components/community/discover';
import { CommunityHome } from '@/components/community/home';
import { Inbox } from '@/components/community/messages';
import { Rankings } from '@/components/community/rankings';
import { Icon, type IconName } from '@/components/icon';
import { SignedIn } from '@/components/social';
import { Label, Row, Screen, tap, Txt } from '@/components/ui';
import * as chat from '@/lib/chat';
import { fetchFriends, fetchNotes, subscribeNotes, useLoad } from '@/lib/social';
import { colors, fonts, radius } from '@/theme';
import { track } from '@/lib/telemetry';

const SECTIONS = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'discover', label: 'Discover', icon: 'search' },
  { id: 'messages', label: 'Messages', icon: 'message' },
  { id: 'challenges', label: 'Challenges', icon: 'flag' },
  { id: 'rankings', label: 'Rankings', icon: 'trophy' },
] as const satisfies readonly { id: string; label: string; icon: IconName }[];
type Section = (typeof SECTIONS)[number]['id'];
const isSection = (s: unknown): s is Section => SECTIONS.some((x) => x.id === s);

/**
 * Community, in five clear areas: Home (activity), Discover (members and groups), Messages,
 * Challenges and Rankings. Uses the app's one shared login — no separate sign-in here.
 * `?s=messages` (etc.) opens a section directly, so links and notifications can land anywhere.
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
  const section: Section = isSection(params.s) ? params.s : 'home';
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
  const badge: Partial<Record<Section, number>> = { messages: unreadDm, discover: requests };

  return (
    <>
      <Row between style={{ paddingTop: 4 }}>
        <Txt v="displayM" numberOfLines={1} style={{ flexShrink: 1 }}>Community</Txt>
        <Row gap={8} style={{ flexShrink: 0 }}>
          {section === 'messages' && (
            <Pressable accessibilityLabel="Encryption and privacy" onPress={() => router.push('/security' as never)} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}><Icon name="lock" size={18} color={colors.textSecondary} /></Pressable>
          )}
          {section === 'challenges' && (
            <Pressable accessibilityLabel="Create a challenge" onPress={() => router.push('/event/new' as never)} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}><Icon name="plus" size={20} /></Pressable>
          )}
          <Pressable accessibilityLabel={`Notifications${unreadNotes ? `, ${unreadNotes} new` : ''}`} onPress={() => { tap(); router.push('/notifications'); }} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="bell" size={20} /><View style={{ position: 'absolute', top: 6, right: 6 }}><Count n={unreadNotes} /></View>
          </Pressable>
        </Row>
      </Row>

      <View accessibilityRole="tablist" style={{ flexDirection: 'row', padding: 4, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
        {SECTIONS.map((s) => {
          const on = s.id === section;
          return (
            <Pressable key={s.id} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={`${s.label}${badge[s.id] ? `, ${badge[s.id]} new` : ''}`} onPress={() => go(s.id)}
              style={{ flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', gap: 3, paddingVertical: 8, paddingHorizontal: 1, borderRadius: radius.lg, backgroundColor: on ? colors.bgRaised : 'transparent' }}>
              <View><Icon name={s.icon} size={18} color={on ? colors.textPrimary : colors.textTertiary} strokeWidth={on ? 2.2 : 1.8} /><Count n={badge[s.id] ?? 0} /></View>
              <Label v="caption" color={on ? colors.textPrimary : colors.textTertiary} allowFontScaling={false} center style={{ fontSize: 10.5, alignSelf: 'stretch', fontFamily: on ? fonts.semibold : fonts.medium }}>{s.label}</Label>
            </Pressable>
          );
        })}
      </View>

      {section === 'home' && <CommunityHome me={me} goTo={go} />}
      {section === 'discover' && <Discover me={me} requests={requests} initial={params.tab === 'groups' ? 'groups' : undefined} />}
      {section === 'messages' && <Inbox me={me} />}
      {section === 'challenges' && <ChallengesHub />}
      {section === 'rankings' && <Rankings me={me} />}
    </>
  );
}
