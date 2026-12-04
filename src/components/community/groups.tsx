import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { ServerList } from '@/components/server-list';
import { Loading } from '@/components/social';
import { Button, Row, SectionHeader, success, tap, Txt } from '@/components/ui';
import { fetchDirectory, joinServer, useLoad } from '@/lib/social';
import { colors, radius, tint, type } from '@/theme';

/**
 * Groups directory: find groups other people already made and join them in one tap, then the
 * official interest groups. Creating your own comes last (it unlocks with a streak: 30 days → 1 group,
 * 60 → 3, 90 → 5). Private groups never appear here; they're joined by invite or link.
 */
export function Groups({ me }: { me: string }) {
  const [q, setQ] = useState('');
  const dir = useLoad(() => fetchDirectory(q.trim()), [q]);
  const mine = (dir.data ?? []).filter((s) => s.my_role);
  const others = (dir.data ?? []).filter((s) => !s.my_role);
  return (
    <>
      <TextInput maxFontSizeMultiplier={1.3} value={q} onChangeText={setQ} placeholder="Search groups by name or topic" placeholderTextColor={colors.textTertiary} accessibilityLabel="Search groups"
        style={[type.bodyM, { height: 44, paddingHorizontal: 16, borderRadius: radius.pill, color: colors.textPrimary, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }]} />
      {mine.length > 0 && <><SectionHeader title="Your groups" />{mine.map((s) => <Item key={s.id} s={s} />)}</>}
      <SectionHeader title={q.trim() ? 'Results' : 'Groups to join'} />
      {dir.loading ? <Loading /> : others.length === 0
        ? <Txt v="bodyS" color={colors.textTertiary}>{q.trim() ? 'No public groups match. Try another word.' : 'No community groups yet. The official ones below are open to everyone.'}</Txt>
        : others.map((s) => <Item key={s.id} s={s} onJoined={dir.reload} />)}
      {!q.trim() && (
        <>
          <SectionHeader title="Official groups" />
          <Txt v="bodyM" color={colors.textSecondary}>Open to everyone. Each has channels for chat, missions, fitness and support.</Txt>
          <ServerList me={me} />
        </>
      )}
      <SectionHeader title="Start your own" />
      <Button label="Create a group" icon="plus" kind="secondary" onPress={() => router.push('/server/new' as never)} />
      <Txt v="caption" color={colors.textTertiary} center>Unlocks with a 30-day streak (1 group) · 60 days (3) · 90 days (5)</Txt>
    </>
  );
}

function Item({ s, onJoined }: { s: Awaited<ReturnType<typeof fetchDirectory>>[number]; onJoined?: () => void }) {
  const [state, setState] = useState<'idle' | 'busy' | 'joined' | 'requested'>('idle');
  const join = async () => {
    tap(); setState('busy');
    try { const r = await joinServer(s.id); setState(r); if (r === 'joined') { success(); onJoined?.(); } } catch { setState('idle'); }
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: s.my_role ? colors.accent : colors.glassBorder }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${s.name}`} onPress={() => router.push(`/server/${s.id}` as never)} style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: tint(s.color, 0.2), alignItems: 'center', justifyContent: 'center' }}><Icon name={s.icon as IconName} size={22} color={s.color} /></View>
      <View style={{ flex: 1, gap: 2 }}>
        <Row gap={6}><Txt v="bodyMStrong" numberOfLines={1} style={{ flexShrink: 1 }}>{s.name}</Txt>{s.visibility === 'private' && <Icon name="lock" size={12} color={colors.textTertiary} />}</Row>
        <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{s.active ? `${s.active} online · ` : ''}{s.members} member{s.members === 1 ? '' : 's'}{s.description ? ` · ${s.description}` : ''}</Txt>
      </View>
      </Pressable>
      {s.my_role ? <Txt v="caption" color={colors.accentLight}>{s.my_role[0].toUpperCase() + s.my_role.slice(1)}</Txt>
        : state === 'requested' ? <Txt v="caption" color={colors.textSecondary}>Requested</Txt>
        : state === 'joined' ? <Txt v="caption" color={colors.success}>Joined</Txt>
        : (
          <Pressable accessibilityRole="button" accessibilityLabel={`${s.visibility === 'private' ? 'Request to join' : 'Join'} ${s.name}`} disabled={state === 'busy'} onPress={join} hitSlop={6}
            style={{ height: 32, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.accent, justifyContent: 'center', opacity: state === 'busy' ? 0.6 : 1 }}>
            <Txt v="caption" color={colors.textOnAccent} style={{ fontWeight: '700' }}>{s.visibility === 'private' ? 'Request' : 'Join'}</Txt>
          </Pressable>
        )}
    </View>
  );
}
