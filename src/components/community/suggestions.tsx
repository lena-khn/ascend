import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { PlayerAvatar } from '@/components/social';
import { success, tap, Txt } from '@/components/ui';
import { recommendServers } from '@/data/servers';
import { addFriend, fetchBoard, fetchDirectory, joinServer, type Friend, useLoad } from '@/lib/social';
import { levelFromXp } from '@/lib/xp';
import { totalXp, useApp } from '@/store/app';
import { colors, radius, tint } from '@/theme';

/**
 * Suggested people and groups for Community → Home. Real members only: people active in this
 * week's rankings who share your skill paths come first; groups match your interests. Nothing is
 * shown when there's nothing real to suggest.
 */
export function Suggestions({ me, friends, joined, onSeeAll }: { me: string; friends: Friend[]; joined: string[]; onSeeAll: (to: 'people' | 'groups') => void }) {
  const mine = useApp((s) => s.profile.paths);
  const level = useApp((s) => levelFromXp(totalXp(s)).level);
  const board = useLoad(() => fetchBoard('global', 'week', 40), [me]);
  const dir = useLoad(() => fetchDirectory(''), [me]);
  const known = new Set([me, ...friends.map((f) => f.id)]);
  const people = (board.data ?? [])
    .filter((r) => !known.has(r.user_id))
    .map((r) => ({ r, shared: (r.crest.paths ?? []).filter((p) => mine.includes(p.id)).length }))
    .sort((a, b) => b.shared - a.shared || b.r.xp - a.r.xp)
    .slice(0, 8);
  const userGroups = (dir.data ?? []).filter((g) => !g.my_role).sort((a, b) => b.active - a.active || b.members - a.members).slice(0, 4)
    .map((g) => ({ id: g.id, name: g.name, icon: g.icon as IconName, color: g.color, sub: `${g.members} member${g.members === 1 ? '' : 's'}${g.active ? ` · ${g.active} online` : ''}` }));
  const official = recommendServers(mine, joined, level).map((s) => ({ id: s.id, name: s.name, icon: s.icon, color: s.color, sub: s.blurb }));
  const groups = [...userGroups, ...official].slice(0, 6);

  return (
    <>
      {people.length > 0 && (
        <View style={{ gap: 8 }}>
          <Header title="PEOPLE YOU MAY KNOW" action="Find people" onPress={() => onSeeAll('people')} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {people.map(({ r, shared }) => <PersonCard key={r.user_id} id={r.user_id} name={r.name} username={r.username} level={r.crest.level} shared={shared} />)}
          </ScrollView>
        </View>
      )}
      {groups.length > 0 && (
        <View style={{ gap: 8 }}>
          <Header title="GROUPS FOR YOU" action="All groups" onPress={() => onSeeAll('groups')} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {groups.map((g) => <GroupCard key={g.id} {...g} />)}
          </ScrollView>
        </View>
      )}
    </>
  );
}

function Header({ title, action, onPress }: { title: string; action: string; onPress: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Txt v="caption" color={colors.textTertiary}>{title}</Txt>
      <Pressable accessibilityRole="link" hitSlop={8} onPress={() => { tap(); onPress(); }}><Txt v="bodyS" color={colors.textSecondary}>{action}</Txt></Pressable>
    </View>
  );
}

function PersonCard({ id, name, username, level, shared }: { id: string; name: string; username: string | null; level?: number; shared: number }) {
  const [state, setState] = useState<'idle' | 'busy' | 'sent' | 'friends' | 'error'>('idle');
  return (
    <View style={card}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${name}'s profile`} onPress={() => router.push(`/player/${id}` as never)} style={{ alignItems: 'center', gap: 6 }}>
        <PlayerAvatar name={name} userId={id} size={56} hideLevel />
        <Txt v="bodyMStrong" numberOfLines={1} center style={{ maxWidth: 120 }}>{name || 'Player'}</Txt>
        <Txt v="caption" color={colors.textTertiary} numberOfLines={1} center>{shared > 0 ? `${shared} shared path${shared === 1 ? '' : 's'}` : level ? `Level ${level}` : username ? `@${username}` : 'Active this week'}</Txt>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Add ${name} as a friend`} disabled={state !== 'idle' && state !== 'error'}
        onPress={async () => { tap(); setState('busy'); try { const r = await addFriend(id); setState(r === 'friends' ? 'friends' : 'sent'); success(); } catch { setState('error'); } }}
        style={{ alignSelf: 'stretch', height: 34, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: state === 'idle' || state === 'error' ? colors.accent : colors.bgElevated }}>
        <Txt v="caption" color={state === 'idle' || state === 'error' ? colors.textOnAccent : colors.textSecondary} style={{ fontWeight: '700' }}>
          {state === 'busy' ? 'Sending…' : state === 'sent' ? 'Requested' : state === 'friends' ? 'Friends' : state === 'error' ? 'Try again' : 'Add friend'}
        </Txt>
      </Pressable>
    </View>
  );
}

function GroupCard({ id, name, icon, color, sub }: { id: string; name: string; icon: IconName; color: string; sub: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'joined' | 'requested'>('idle');
  return (
    <View style={card}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${name}`} onPress={() => router.push(`/server/${id}` as never)} style={{ alignItems: 'center', gap: 6 }}>
        <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: tint(color, 0.18), alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={26} color={color} /></View>
        <Txt v="bodyMStrong" numberOfLines={1} center style={{ maxWidth: 120 }}>{name}</Txt>
        <Txt v="caption" color={colors.textTertiary} numberOfLines={1} center style={{ maxWidth: 120 }}>{sub}</Txt>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={state === 'joined' ? `Open ${name}` : `Join ${name}`} disabled={state === 'busy' || state === 'requested'}
        onPress={async () => {
          tap();
          if (state === 'joined') { router.push(`/server/${id}` as never); return; }
          setState('busy');
          try { const r = await joinServer(id); setState(r); if (r === 'joined') success(); } catch { setState('idle'); }
        }}
        style={{ alignSelf: 'stretch', height: 34, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: state === 'joined' || state === 'requested' ? colors.bgElevated : colors.accent }}>
        <Txt v="caption" color={state === 'joined' || state === 'requested' ? colors.textSecondary : colors.textOnAccent} style={{ fontWeight: '700' }}>
          {state === 'busy' ? 'Joining…' : state === 'joined' ? 'Open' : state === 'requested' ? 'Requested' : 'Join'}
        </Txt>
      </Pressable>
    </View>
  );
}

const card = { width: 140, alignItems: 'center' as const, gap: 10, padding: 12, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder };
