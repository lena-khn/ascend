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
import { Segmented, SignedIn } from '@/components/social';
import { Button, Card, Label, Row, Screen, tap, Txt } from '@/components/ui';
import * as chat from '@/lib/chat';
import { fetchFriends, fetchNotes, subscribeNotes, useLoad } from '@/lib/social';
import { colors, fonts, radius } from '@/theme';
import { track } from '@/lib/telemetry';

// Five plain sections, always in the same place, each one tap away. Nothing hides behind header icons.
const TABS = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'discover', label: 'Discover', icon: 'search' },
  { id: 'messages', label: 'Messages', icon: 'message' },
  { id: 'challenges', label: 'Challenges', icon: 'flag' },
  { id: 'rankings', label: 'Rankings', icon: 'trophy' },
] as const satisfies readonly { id: string; label: string; icon: IconName }[];
type Section = (typeof TABS)[number]['id'];
const isSection = (s: unknown): s is Section => TABS.some((x) => x.id === s);
type Find = 'find' | 'friends' | 'requests' | 'groups';

/**
 * Community, simply: Home (what your people are doing) · Discover (people and groups) · Messages ·
 * Challenges · Rankings. Uses the app's one shared login. `?s=discover` (etc.) opens a section; old
 * links still work: `?s=groups` and `?s=discover&tab=groups` open Discover → Groups, `?s=chats` Messages.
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
  const legacy = params.s === 'groups' || (params.s === 'discover' && params.tab === 'groups');
  const section: Section = legacy ? 'discover' : params.s === 'chats' ? 'messages' : isSection(params.s) ? params.s : 'home';
  const [find, setFind] = useState<Find | null>(legacy ? 'groups' : null);
  const go = (s: Section) => { tap(); track('community_section', { section: s }); router.setParams({ s, tab: undefined } as never); };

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
  // Discover opens on requests when someone is waiting, otherwise on search.
  const view: Find = find ?? (requests ? 'requests' : 'find');

  return (
    <>
      <Row between style={{ paddingTop: 4 }}>
        <Txt v="displayM" numberOfLines={1} style={{ flexShrink: 1 }}>Community</Txt>
        <Pressable accessibilityRole="button" accessibilityLabel={`Notifications${unreadNotes ? `, ${unreadNotes} new` : ''}`} onPress={() => { tap(); router.push('/notifications'); }}
          style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="bell" size={20} /><View style={{ position: 'absolute', top: 6, right: 6 }}><Count n={unreadNotes} /></View>
        </Pressable>
      </Row>

      <View accessibilityRole="tablist" style={{ flexDirection: 'row', padding: 4, gap: 2, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
        {TABS.map((t) => {
          const on = t.id === section;
          const n = badge[t.id] ?? 0;
          return (
            <Pressable key={t.id} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={`${t.label}${n ? `, ${n} new` : ''}`} onPress={() => go(t.id)}
              style={({ pressed }) => ({ flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', gap: 3, minHeight: 54, paddingHorizontal: 1, borderRadius: radius.lg, backgroundColor: on ? colors.accent : pressed ? colors.bgElevated : 'transparent' })}>
              <View>
                <Icon name={t.icon} size={18} color={on ? colors.textOnAccent : colors.textSecondary} strokeWidth={on ? 2.2 : 1.8} />
                <Count n={n} />
              </View>
              <Label v="caption" allowFontScaling={false} numberOfLines={1} color={on ? colors.textOnAccent : colors.textSecondary} style={{ fontSize: 10.5, fontFamily: on ? fonts.semibold : fonts.medium }}>{t.label}</Label>
            </Pressable>
          );
        })}
      </View>

      {section === 'home' && <CommunityHome me={me} goTo={(x) => go(x)} />}
      {section === 'discover' && (
        <>
          {/* One selector: find people, your friends, requests waiting on you, groups. */}
          <Segmented value={view} onChange={(f) => { setFind(f); track('discover_tab', { tab: f }); }}
            items={[{ id: 'find', label: 'Find' }, { id: 'friends', label: 'Friends' }, { id: 'requests', label: requests ? `Requests ${requests}` : 'Requests' }, { id: 'groups', label: 'Groups' }] as const} />
          {view !== 'groups' ? <People me={me} tab={view} /> : (
            <>
              <GroupsTab me={me} />
              <Card onPress={() => router.push('/guilds' as never)} style={{ gap: 4 }}>
                <Row gap={8}><Icon name="shield" size={16} color={colors.accentLight} /><Txt v="headingS">Guilds</Txt></Row>
                <Txt v="bodyS" color={colors.textSecondary}>Small teams that climb the season rankings together.</Txt>
              </Card>
            </>
          )}
        </>
      )}
      {section === 'messages' && (
        <>
          <Inbox me={me} />
          <Pressable accessibilityRole="button" onPress={() => router.push('/security' as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center' }} hitSlop={6}>
            <Icon name="lock" size={13} color={colors.textTertiary} /><Txt v="caption" color={colors.textTertiary}>Private chats are end-to-end encrypted</Txt>
          </Pressable>
        </>
      )}
      {section === 'challenges' && (
        <>
          <Button label="Create a challenge" icon="plus" kind="secondary" onPress={() => router.push('/event/new' as never)} />
          <ChallengesHub />
        </>
      )}
      {section === 'rankings' && <Rankings me={me} />}
    </>
  );
}
