import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { ServerList } from '@/components/server-list';
import { Loading, SignedIn } from '@/components/social';
import { Button, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { fetchDirectory, useLoad } from '@/lib/social';
import { colors, radius, tint, type } from '@/theme';

/** Official interest servers plus servers people create — search, join, or start your own. */
export default function Servers() {
  return (
    <Screen>
      <TopBar title="Servers" />
      <SignedIn>{(me) => <List me={me} />}</SignedIn>
    </Screen>
  );
}

function List({ me }: { me: string }) {
  const [q, setQ] = useState('');
  const dir = useLoad(() => fetchDirectory(q.trim()), [q]);
  const mine = (dir.data ?? []).filter((s) => s.my_role);
  const others = (dir.data ?? []).filter((s) => !s.my_role);
  return (
    <>
      <Button label="Create a server" icon="plus" onPress={() => router.push('/server/new' as never)} />
      <TextInput value={q} onChangeText={setQ} placeholder="Search community servers" placeholderTextColor={colors.textTertiary} accessibilityLabel="Search servers"
        style={[type.bodyM, { height: 44, paddingHorizontal: 16, borderRadius: radius.pill, color: colors.textPrimary, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }]} />
      {mine.length > 0 && <><SectionHeader title="Your servers" />{mine.map((s) => <Item key={s.id} s={s} />)}</>}
      <SectionHeader title={q.trim() ? 'Results' : 'Made by the community'} />
      {dir.loading ? <Loading /> : others.length === 0 ? <Txt v="bodyS" color={colors.textTertiary}>{q.trim() ? 'No public servers match.' : 'No community servers yet — start the first one.'}</Txt> : others.map((s) => <Item key={s.id} s={s} />)}
      {!q.trim() && (
        <>
          <SectionHeader title="Official servers" />
          <Txt v="bodyM" color={colors.textSecondary}>Each has channels for chat, missions, fitness and support.</Txt>
          <ServerList me={me} />
        </>
      )}
    </>
  );
}

function Item({ s }: { s: Awaited<ReturnType<typeof fetchDirectory>>[number] }) {
  return (
    <Pressable onPress={() => router.push(`/server/${s.id}` as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: s.my_role ? colors.accent : colors.glassBorder }}>
      <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: tint(s.color, 0.2), alignItems: 'center', justifyContent: 'center' }}><Icon name={s.icon as IconName} size={22} color={s.color} /></View>
      <View style={{ flex: 1, gap: 2 }}>
        <Row gap={6}><Txt v="bodyMStrong" numberOfLines={1} style={{ flexShrink: 1 }}>{s.name}</Txt>{s.visibility === 'private' && <Icon name="lock" size={12} color={colors.textTertiary} />}</Row>
        <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{s.active ? `${s.active} online · ` : ''}{s.members} member{s.members === 1 ? '' : 's'}{s.description ? ` · ${s.description}` : ''}</Txt>
      </View>
      {s.my_role && <Txt v="caption" color={colors.accentLight}>{s.my_role[0].toUpperCase() + s.my_role.slice(1)}</Txt>}
    </Pressable>
  );
}
