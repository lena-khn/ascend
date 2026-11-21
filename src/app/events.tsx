import { router } from 'expo-router';
import { View } from 'react-native';

import { Icon } from '@/components/icon';
import { Loading, SignedIn } from '@/components/social';
import { Card, Row, Screen, TopBar, Txt } from '@/components/ui';
import { prettyDate } from '@/lib/dates';
import { fetchEvents, useLoad } from '@/lib/social';
import { colors } from '@/theme';

/** Community events: live, upcoming and finished, with real participant counts. */
export default function Events() {
  return (
    <Screen>
      <TopBar title="Events" />
      <SignedIn>{() => <List />}</SignedIn>
    </Screen>
  );
}

function List() {
  const e = useLoad(fetchEvents, []);
  if (e.loading) return <Loading />;
  if (e.error) return <Loading error={e.error} />;
  const today = new Date().toISOString().slice(0, 10);
  const status = (s: string, en: string) => (today < s ? 'UPCOMING' : today > en ? 'FINISHED' : 'LIVE');
  return (
    <View style={{ gap: 10 }}>
      {e.data!.events.map((ev) => {
        const st = status(ev.starts, ev.ends);
        return (
          <Card key={ev.id} accent={st === 'LIVE' ? colors.accent : undefined} onPress={() => router.push(`/event/${ev.id}` as never)}>
            <Row between><Txt v="hudS" color={st === 'LIVE' ? colors.accentLight : colors.textSecondary}>{st}{ev.kind === 'guild' ? ' · GUILDS' : ''}</Txt><Row gap={6}><Icon name="users" size={14} color={colors.textTertiary} /><Txt v="caption" color={colors.textTertiary}>{e.data!.counts[ev.id] ?? 0} joined</Txt></Row></Row>
            <Txt v="headingM">{ev.title}</Txt>
            <Txt v="bodyS" color={colors.textSecondary}>{ev.description}</Txt>
            <Txt v="caption" color={colors.textTertiary}>{prettyDate(ev.starts)} – {prettyDate(ev.ends)}</Txt>
          </Card>
        );
      })}
      {!e.data!.events.length && <Card><Txt v="bodyS" color={colors.textSecondary}>No events right now.</Txt></Card>}
    </View>
  );
}
