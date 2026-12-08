import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Discover, type DiscoverView } from '@/components/community/discover';
import { CommunityHome } from '@/components/community/home';
import { Inbox } from '@/components/community/messages';
import { ProfileView } from '@/components/community/profile-view';
import { Icon, type IconName } from '@/components/icon';
import { SignedIn } from '@/components/social';
import { Label, Screen, tap, Txt } from '@/components/ui';
import * as chat from '@/lib/chat';
import { fetchFriends, fetchNotes, subscribeNotes, useLoad } from '@/lib/social';
import { track } from '@/lib/telemetry';
import { colors, fonts, radius } from '@/theme';

// Instagram's five places, in the same order: Home · Discover · Create · Messages · Profile.
// Create isn't a page here — like Instagram's +, it opens the post editor.
const TABS = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'discover', label: 'Discover', icon: 'search' },
  { id: 'create', label: 'Create', icon: 'plus' },
  { id: 'messages', label: 'Messages', icon: 'send' },
  { id: 'profile', label: 'Profile', icon: 'user' },
] as const satisfies readonly { id: string; label: string; icon: IconName }[];
type Section = Exclude<(typeof TABS)[number]['id'], 'create'>;
const SECTIONS: Section[] = ['home', 'discover', 'messages', 'profile'];
const isSection = (s: unknown): s is Section => SECTIONS.includes(s as Section);
const VIEWS: DiscoverView[] = ['requests', 'friends', 'groups', 'challenges', 'rankings'];

/**
 * Community, simply: the same five places as Instagram, always in the same spot, one tap each. Uses the
 * app's one login. Links: `?s=discover` (etc.) opens a section; `&v=groups|challenges|rankings|friends|requests`
 * a part of Discover. Old links still work (`?s=chats`, `?s=groups`, `?s=challenges`, `?s=rankings`).
 */
export default function Community() {
  return (
    <Screen tabs>
      <SignedIn>{(me) => <Hub me={me} />}</SignedIn>
    </Screen>
  );
}

function Count({ n, dot }: { n: number; dot?: boolean }) {
  if (!n) return null;
  if (dot) return <View style={[s.dot]} />;
  return <View style={s.count}><Txt v="caption" color={colors.textOnAccent} style={{ fontSize: 9, lineHeight: 12, fontWeight: '700' }}>{n > 99 ? '99+' : n}</Txt></View>;
}

function Hub({ me }: { me: string }) {
  const params = useLocalSearchParams<{ s?: string; tab?: string; v?: string }>();
  // Old links: groups / challenges / rankings now live inside Discover; chats is Messages.
  const legacyView: DiscoverView | null = params.s === 'groups' || (params.s === 'discover' && params.tab === 'groups') ? 'groups'
    : params.s === 'challenges' ? 'challenges' : params.s === 'rankings' ? 'rankings' : null;
  const section: Section = legacyView ? 'discover' : params.s === 'chats' ? 'messages' : isSection(params.s) ? params.s : 'home';
  const linked = legacyView ?? (VIEWS.includes(params.v as DiscoverView) ? (params.v as DiscoverView) : 'main');
  const [view, setView] = useState<DiscoverView>(linked);
  const [seenLink, setSeenLink] = useState(linked);
  if (linked !== seenLink) { setSeenLink(linked); setView(linked); }

  const go = (t: (typeof TABS)[number]['id']) => {
    tap();
    if (t === 'create') { track('community_section', { section: 'create' }); router.push('/post/new' as never); return; }
    track('community_section', { section: t });
    if (t === section && t === 'discover') setView('main'); // tapping Discover again goes back to its start, like Instagram
    router.setParams({ s: t, tab: undefined, v: undefined } as never);
  };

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
  const title = section === 'home' ? 'Community' : section === 'discover' ? 'Discover' : section === 'messages' ? 'Messages' : 'Profile';

  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4 }}>
        <Txt v="displayM" numberOfLines={1} style={{ flexShrink: 1 }}>{title}</Txt>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Notifications${unreadNotes ? `, ${unreadNotes} new` : ''}`} onPress={() => { tap(); router.push('/notifications'); }} style={s.headBtn}>
            <Icon name="heart" size={20} /><View style={{ position: 'absolute', top: 7, right: 7 }}><Count n={unreadNotes} dot /></View>
          </Pressable>
        </View>
      </View>

      {/* The five places. Labels stay on: nobody has to guess what an icon means. */}
      <View accessibilityRole="tablist" style={s.bar}>
        {TABS.map((t) => {
          const on = t.id === section;
          const n = t.id === 'create' ? 0 : badge[t.id as Section] ?? 0;
          if (t.id === 'create') {
            return (
              <Pressable key={t.id} accessibilityRole="button" accessibilityLabel="Create a post" onPress={() => go('create')} style={s.tab}>
                <View style={s.create}><Icon name="plus" size={18} color={colors.textOnAccent} strokeWidth={2.6} /></View>
                <Label v="caption" allowFontScaling={false} numberOfLines={1} color={colors.textSecondary} style={{ fontSize: 10.5, fontFamily: fonts.medium }}>Create</Label>
              </Pressable>
            );
          }
          return (
            <Pressable key={t.id} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={`${t.label}${n ? `, ${n} new` : ''}`} onPress={() => go(t.id)}
              style={({ pressed }) => [s.tab, pressed && { opacity: 0.7 }]}>
              <View>
                <Icon name={t.icon} size={21} color={on ? colors.textPrimary : colors.textTertiary} strokeWidth={on ? 2.3 : 1.8} />
                <View style={{ position: 'absolute', top: -5, right: -9 }}><Count n={n} /></View>
              </View>
              <Label v="caption" allowFontScaling={false} numberOfLines={1} color={on ? colors.textPrimary : colors.textTertiary} style={{ fontSize: 10.5, fontFamily: on ? fonts.semibold : fonts.medium }}>{t.label}</Label>
              <View style={{ height: 2, width: 18, borderRadius: 1, backgroundColor: on ? colors.steel : 'transparent' }} />
            </Pressable>
          );
        })}
      </View>

      {section === 'home' && <CommunityHome me={me} goTo={() => { setView('main'); router.setParams({ s: 'discover', v: undefined } as never); }} />}
      {section === 'discover' && <Discover me={me} view={view} setView={(v) => { setView(v); }} requests={requests} />}
      {section === 'messages' && <Inbox me={me} />}
      {section === 'profile' && <ProfileView id={me} me={me} />}
    </>
  );
}

const s = StyleSheet.create({
  headBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' },
  bar: { flexDirection: 'row', paddingTop: 6, paddingBottom: 2, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder },
  tab: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', gap: 3, minHeight: 56 },
  create: { width: 34, height: 26, borderRadius: 9, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  count: { minWidth: 17, height: 17, borderRadius: 9, backgroundColor: colors.steel, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderWidth: 1.5, borderColor: colors.bgBase },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#FF5C7A', borderWidth: 1.5, borderColor: colors.bgBase },
});
