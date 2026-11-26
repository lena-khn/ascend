import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Icon } from '@/components/icon';
import { Card, Row, Screen, TopBar, Txt } from '@/components/ui';
import { bossById } from '@/data/bosses';
import { missionKind } from '@/data/paths';
import { addDays, dateKey, prettyDate } from '@/lib/dates';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

/** Completed mission history: missions, side quests and bosses, newest day first. */
export default function History() {
  const s = useApp();
  const [days, setDays] = useState(14);
  const today = dateKey();
  const list = Array.from({ length: days }, (_, i) => addDays(today, -i)).map((d) => {
    const missions = s.habits.filter((h) => (s.completions[h.id] ?? []).includes(d)).map((h) => ({ h, at: s.completedAt[`${h.id}:${d}`] }));
    const tasks = s.tasks.filter((t) => t.done && t.date === d);
    const bosses = Object.entries(s.bosses).filter(([, r]) => r.wonAt && dateKey(new Date(r.wonAt)) === d).map(([id]) => bossById(id)?.name ?? id);
    const xp = s.xp.filter((e) => e.date === d).reduce((a, e) => a + e.amount, 0);
    return { d, missions, tasks, bosses, xp };
  }).filter((x) => x.missions.length || x.tasks.length || x.bosses.length);

  return (
    <Screen>
      <TopBar title="Completion history" />
      {list.length === 0 && <Card><Txt v="bodyM" color={colors.textSecondary}>Nothing completed in the last {days} days yet. Your first mission will show up here.</Txt></Card>}
      {list.map((x) => (
        <View key={x.d} style={{ gap: 8 }}>
          <Row between><Txt v="headingS">{x.d === today ? 'Today' : prettyDate(x.d)}</Txt><Txt v="hudS" color={colors.accentLight}>+{x.xp} XP</Txt></Row>
          <Card style={{ gap: 10 }}>
            {x.bosses.map((b) => <Row key={b} gap={10}><Icon name="swords" size={16} color={colors.accentLight} /><Txt v="bodyMStrong" style={{ flex: 1 }}>Defeated {b}</Txt></Row>)}
            {x.missions.map(({ h, at }) => (
              <Row key={h.id} gap={10}>
                <Icon name="check" size={16} color={colors.accentLight} />
                <View style={{ flex: 1 }}><Txt v="bodyM">{h.title}</Txt><Txt v="caption" color={colors.textTertiary}>{missionKind(h)}{at ? ` · ${new Date(at).toTimeString().slice(0, 5)}` : ''}</Txt></View>
              </Row>
            ))}
            {x.tasks.map((t) => (
              <Row key={t.id} gap={10}>
                <Icon name="flag" size={16} color={colors.textSecondary} />
                <View style={{ flex: 1 }}><Txt v="bodyM">{t.title}</Txt><Txt v="caption" color={colors.textTertiary}>Side quest{t.doneAt ? ` · ${new Date(t.doneAt).toTimeString().slice(0, 5)}` : ''}</Txt></View>
              </Row>
            ))}
          </Card>
        </View>
      ))}
      {days < 90 && <Txt v="bodyMStrong" color={colors.accentLight} center onPress={() => setDays(days + 30)}>Show older</Txt>}
      <Txt v="caption" color={colors.textTertiary} center onPress={() => router.push('/xp')}>Every XP point and where it came from → XP history</Txt>
    </Screen>
  );
}
