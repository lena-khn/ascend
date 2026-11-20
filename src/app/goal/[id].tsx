import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/icon';
import { TaskRow } from '@/components/rows';
import { ProgressBar, Ring } from '@/components/rpg';
import { Button, Card, Empty, Input, Screen, SectionHeader, success, tap, TopBar, Txt } from '@/components/ui';
import { daysBetween, dateKey, prettyDate } from '@/lib/dates';
import { useApp } from '@/store/app';
import { colors, pillarColors, radius } from '@/theme';

export default function GoalDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useApp();
  const [task, setTask] = useState('');
  const g = s.goals.find((x) => x.id === id);
  if (!g) return <Screen><TopBar /><Empty icon="target" title="Goal not found" body="It may have been removed." /></Screen>;

  const color = pillarColors[g.pillar];
  const done = g.milestones.filter((m) => m.done).length;
  const pct = done / Math.max(1, g.milestones.length);
  const left = daysBetween(dateKey(), g.deadline);
  const tasks = s.tasks.filter((t) => t.goalId === g.id);

  return (
    <Screen>
      <TopBar title="Goal" />
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Ring progress={pct} size={96} color={color}><Txt v="hudM">{Math.round(pct * 100)}%</Txt></Ring>
        <View style={{ flex: 1, gap: 4 }}>
          <Txt v="headingL">{g.title}</Txt>
          <Txt v="bodyS" color={colors.textTertiary}>{g.completedAt ? 'Completed' : left >= 0 ? `${left} days left · ${prettyDate(g.deadline)}` : 'Past the deadline. Move it — that’s allowed.'}</Txt>
          {g.why && <Txt v="bodyS" color={colors.textSecondary}>“{g.why}”</Txt>}
        </View>
      </Card>

      <SectionHeader title="Milestones" action={`${done}/${g.milestones.length}`} />
      <View style={{ gap: 8 }}>
        {g.milestones.map((m, i) => (
          <Pressable key={m.id} accessibilityRole="checkbox" accessibilityState={{ checked: m.done }} onPress={() => { if (!m.done) success(); else tap(); s.toggleMilestone(g.id, m.id); }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.lg, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: m.done ? color : colors.borderSubtle }}>
            <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: m.done ? color : colors.bgElevated }}>
              {m.done ? <Icon name="check" size={16} color={colors.textOnAccent} strokeWidth={3} /> : <Txt v="hudS">{i + 1}</Txt>}
            </View>
            <Txt v="bodyMStrong" style={{ flex: 1 }} color={m.done ? colors.textSecondary : colors.textPrimary}>{m.title}</Txt>
            <Txt v="hudS" color={m.done ? color : colors.textTertiary}>+50 XP</Txt>
          </Pressable>
        ))}
      </View>
      <ProgressBar progress={pct} height={6} color={color} />

      <SectionHeader title="Tasks for this goal" />
      {tasks.map((t) => <TaskRow key={t.id} task={t} onToggle={() => s.toggleTask(t.id)} />)}
      <Input label="Add a task for today" value={task} onChangeText={setTask} placeholder="Book a running track slot" />
      <Button label="Add task" kind="secondary" disabled={!task.trim()} onPress={() => { s.addTask({ title: task.trim(), priority: 'high', goalId: g.id }); setTask(''); }} />
      <Button label="Turn this into a daily habit" kind="ghost" icon="calendar" onPress={() => router.push('/habit/new')} />
    </Screen>
  );
}
