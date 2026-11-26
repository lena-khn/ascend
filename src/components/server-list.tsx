import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Row, Txt } from '@/components/ui';
import { SERVERS } from '@/data/servers';
import { fetchServerStats, myServers, useLoad } from '@/lib/social';
import { totalXp, useApp } from '@/store/app';
import { colors, radius, tint } from '@/theme';

/** Interest servers with real member counts and who's online. */
export function ServerList({ me, limit }: { me: string; limit?: number }) {
  const stats = useLoad(fetchServerStats, []);
  const joined = useLoad(() => myServers(me), [me]);
  const xp = useApp((s) => totalXp(s));
  const st = (id: string) => stats.data?.find((x) => x.server_id === id);
  const list = [...SERVERS].sort((a, b) => Number((joined.data ?? []).includes(b.id)) - Number((joined.data ?? []).includes(a.id)) || (st(b.id)?.active ?? 0) - (st(a.id)?.active ?? 0)).slice(0, limit);
  return (
    <View style={{ gap: 8 }}>
      {list.map((sv) => {
        const s = st(sv.id);
        const locked = (sv.minXp ?? 0) > xp;
        const isMember = (joined.data ?? []).includes(sv.id);
        return (
          <Pressable key={sv.id} onPress={() => router.push(`/server/${sv.id}` as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: isMember ? colors.accent : colors.glassBorder, opacity: locked ? 0.6 : 1 }}>
            <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: tint(sv.color, 0.2), alignItems: 'center', justifyContent: 'center' }}><Icon name={locked ? 'lock' : sv.icon} size={22} color={sv.color} /></View>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt v="bodyMStrong">{sv.name}</Txt>
              <Row gap={8}>
                {(s?.active ?? 0) > 0 && <Row gap={4}><View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#3DDC97' }} /><Txt v="caption" color={colors.textSecondary}>{s!.active} online</Txt></Row>}
                <Txt v="caption" color={colors.textTertiary}>{s?.members ?? 0} member{(s?.members ?? 0) === 1 ? '' : 's'}{s?.messages_today ? ` · ${s.messages_today} msgs today` : ''}</Txt>
              </Row>
            </View>
            {isMember && <Txt v="caption" color={colors.accentLight}>JOINED</Txt>}
          </Pressable>
        );
      })}
    </View>
  );
}
