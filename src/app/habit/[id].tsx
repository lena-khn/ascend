import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Icon } from '@/components/icon';
import { StatTile } from '@/components/rpg';
import { Button, Card, Empty, IconTile, Row, Screen, TopBar, Txt } from '@/components/ui';
import { PATHS } from '@/data/content';
import { addDays, dateKey, lastDays } from '@/lib/dates';
import { XP } from '@/lib/xp';
import { isDone, isScheduled, useApp } from '@/store/app';
import { colors, pillarColors, radius, tint } from '@/theme';

export default function HabitDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useApp();
  const h = s.habits.find((x) => x.id === id);
  if (!h) return <Screen><TopBar /><Empty icon="calendar" title="Habit not found" body="It may have been deleted." /></Screen>;

  const color = pillarColors[h.pillar];
  const days = lastDays(35);
  const planned = days.filter((d) => isScheduled(h, d) && new Date(d + 'T23:59:59').getTime() >= h.createdAt);
  const done = planned.filter((d) => isDone(s, h.id, d)).length;
  let run = 0;
  for (let d = dateKey(); run < 400; d = addDays(d, -1)) {
    if (!isScheduled(h, d)) { if (new Date(d).getTime() < h.createdAt) break; continue; }
    if (isDone(s, h.id, d) || s.recovered.includes(d)) run++; else if (d !== dateKey()) break;
    if (new Date(d + 'T00:00:00').getTime() < h.createdAt - 86_400_000) break;
  }
  const science = h.why ?? PATHS.find((p) => p.pillar === h.pillar)?.science;

  return (
    <Screen footer={<Button label="Delete habit" kind="ghost" onPress={() => { s.removeHabit(h.id); router.back(); }} />}>
      <TopBar title="Habit" />
      <Row>
        <IconTile icon={h.icon} color={color} size={52} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="headingL">{h.kind === 'break' ? `Avoid: ${h.title}` : h.title}</Txt>
          <Txt v="bodyS" color={colors.textTertiary}>{h.time} · +{XP.habit[h.difficulty]} XP{h.private ? ' · private' : ''}</Txt>
        </View>
      </Row>
      <Row gap={10}>
        <StatTile value={String(run)} label="Current streak" icon="flame" />
        <StatTile value={`${planned.length ? Math.round((done / planned.length) * 100) : 0}%`} label="Last 5 weeks" icon="chart" />
      </Row>
      <Card>
        <Txt v="headingS">History</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {days.map((d) => {
            const sched = isScheduled(h, d);
            const ok = isDone(s, h.id, d);
            const rec = s.recovered.includes(d);
            return <View key={d} accessibilityLabel={`${d} ${ok ? 'done' : sched ? 'missed' : 'rest'}`} style={{ width: 38, height: 38, borderRadius: radius.sm, backgroundColor: ok ? color : rec ? tint(color, 0.45) : sched ? colors.bgRaised : colors.bgElevated, opacity: sched || ok ? 1 : 0.4 }} />;
          })}
        </View>
        <Txt v="caption" color={colors.textTertiary}>Last 35 days · lighter squares are recovered days</Txt>
      </Card>
      {science && (
        <Card>
          <Row gap={8}><Icon name="sparkles" size={16} color={colors.accentLight} /><Txt v="hudS" color={colors.accentLight}>{h.why ? 'YOUR CUE' : 'WHY IT WORKS'}</Txt></Row>
          <Txt v="bodyM" color={colors.textSecondary}>{science}</Txt>
        </Card>
      )}
    </Screen>
  );
}
