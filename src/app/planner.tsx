import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { TaskRow } from '@/components/rows';
import { Button, Card, Chip, Input, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { addDays, dateKey, prettyDate } from '@/lib/dates';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

export default function Planner() {
  const s = useApp();
  const [day, setDay] = useState(dateKey());
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<'high' | 'normal'>('normal');
  const tasks = s.tasks.filter((t) => t.date === day).sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99'));
  const pri = tasks.filter((t) => t.priority === 'high');
  const rest = tasks.filter((t) => t.priority !== 'high');
  const done = tasks.filter((t) => t.done).length;
  const evening = new Date().getHours() >= 18;

  return (
    <Screen>
      <TopBar title="Daily planner" />
      <Row between>
        <Chip label="‹ Prev" onPress={() => setDay(addDays(day, -1))} />
        <Txt v="headingS">{day === dateKey() ? 'Today' : prettyDate(day)}</Txt>
        <Chip label="Next ›" onPress={() => setDay(addDays(day, 1))} />
      </Row>
      <Card>
        <Input label="Add to this day" value={title} onChangeText={setTitle} placeholder="Finish chapter 3 notes" />
        <Row gap={8}>
          <Chip label="Priority" selected={priority === 'high'} onPress={() => setPriority('high')} />
          <Chip label="Normal" selected={priority === 'normal'} onPress={() => setPriority('normal')} />
          <View style={{ flex: 1 }} />
          <Button label="Add" style={{ height: 40 }} disabled={!title.trim()} onPress={() => { s.addTask({ title: title.trim(), priority, date: day }); setTitle(''); }} />
        </Row>
        <Txt v="caption" color={colors.textTertiary}>Keep it to 1–3 priorities. A short list you finish beats a long one you don’t.</Txt>
      </Card>
      <SectionHeader title="Priorities" action={`${pri.filter((t) => t.done).length}/${pri.length}`} />
      {pri.length ? pri.map((t) => <TaskRow key={t.id} task={t} onToggle={() => s.toggleTask(t.id)} onLongPress={() => s.removeTask(t.id)} />) : <Txt v="bodyS" color={colors.textTertiary}>No priorities set.</Txt>}
      <SectionHeader title="Everything else" />
      {rest.length ? rest.map((t) => <TaskRow key={t.id} task={t} onToggle={() => s.toggleTask(t.id)} onLongPress={() => s.removeTask(t.id)} />) : <Txt v="bodyS" color={colors.textTertiary}>Nothing else planned.</Txt>}
      <Card accent={evening ? colors.accent : undefined}>
        <Txt v="headingS">Review the day</Txt>
        <Txt v="bodyS" color={colors.textSecondary}>{done} of {tasks.length} tasks done. What went well, what was hard, what’s next?</Txt>
        <Button label="Do evening check-in" kind={evening ? 'primary' : 'secondary'} onPress={() => router.push('/check-in')} />
      </Card>
      <Txt v="caption" color={colors.textTertiary} center>Hold a task to delete it.</Txt>
    </Screen>
  );
}
