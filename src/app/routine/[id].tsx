import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { HabitRow } from '@/components/rows';
import { ProgressBar } from '@/components/rpg';
import { Card, Empty, Row, Screen, TopBar, Txt } from '@/components/ui';
import { dateKey } from '@/lib/dates';
import { isDone, useApp } from '@/store/app';
import { colors } from '@/theme';

export default function RoutineDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useApp();
  const r = s.routines.find((x) => x.id === id);
  if (!r) return <Screen><TopBar /><Empty icon="calendar" title="Routine not found" body="It may have been removed." /></Screen>;
  const steps = r.habitIds.map((hid) => s.habits.find((h) => h.id === hid)).filter((h): h is NonNullable<typeof h> => !!h);
  const today = dateKey();
  const done = steps.filter((h) => isDone(s, h.id, today)).length;

  return (
    <Screen>
      <TopBar title={r.name} />
      <Card>
        <Row between><Txt v="headingS">Starts {r.time}</Txt><Txt v="hudM" color={done === steps.length && steps.length ? colors.accent : colors.textPrimary}>{done}/{steps.length}</Txt></Row>
        <ProgressBar progress={done / Math.max(1, steps.length)} />
        <Txt v="bodyS" color={colors.textSecondary}>{done === steps.length && steps.length ? 'Routine complete. +20 XP bonus earned.' : 'Finish every step today for a +20 XP bonus.'}</Txt>
      </Card>
      <View style={{ gap: 8 }}>
        {steps.map((h, i) => (
          <View key={h.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Txt v="hudS" color={colors.textTertiary} style={{ width: 16 }}>{i + 1}</Txt>
            <View style={{ flex: 1 }}><HabitRow habit={h} done={isDone(s, h.id, today)} onToggle={() => s.toggleHabit(h.id)} /></View>
          </View>
        ))}
      </View>
    </Screen>
  );
}
