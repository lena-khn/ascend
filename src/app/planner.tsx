import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { TASK_CATEGORIES, TaskRow } from '@/components/rows';
import { Button, Card, Chip, IconButton, Input, Row, Screen, SectionHeader, tap, TopBar, Txt } from '@/components/ui';
import { addDays, dateKey, dayShort, prettyDate } from '@/lib/dates';
import { useApp, type TaskCategory } from '@/store/app';
import { colors, radius } from '@/theme';

/** Everyday tasks: a week at a glance, add to any day, overdue tasks you can move. No XP needed. */
export default function Planner() {
  const s = useApp();
  const today = dateKey();
  const [day, setDay] = useState(today);
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<'high' | 'normal'>('normal');
  const [category, setCategory] = useState<TaskCategory>('personal');
  const [filter, setFilter] = useState<TaskCategory | 'all'>('all');

  // Week strip: starts on the Monday of the selected day's week.
  const monday = addDays(day, -((new Date(day + 'T12:00:00').getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const open = (d: string) => s.tasks.filter((t) => t.date === d && !t.done && !t.movedTo).length;

  const tasks = s.tasks.filter((t) => t.date === day && (filter === 'all' || t.category === filter)).sort((a, b) => Number(a.done) - Number(b.done) || (a.time ?? '99').localeCompare(b.time ?? '99'));
  const pri = tasks.filter((t) => t.priority === 'high');
  const rest = tasks.filter((t) => t.priority !== 'high');
  const done = tasks.filter((t) => t.done).length;
  const overdue = day === today ? s.tasks.filter((t) => t.date < today && t.date >= addDays(today, -14) && !t.done && !t.movedTo) : [];
  const evening = new Date().getHours() >= 18;

  return (
    <Screen>
      <TopBar title="Mission board" right={<IconButton icon="clock" label="Mission history" onPress={() => router.push('/history' as never)} />} />
      <Row between>
        <Chip label="‹" onPress={() => setDay(addDays(day, -7))} />
        <Txt v="headingS">{day === today ? 'Today' : prettyDate(day)}</Txt>
        <Chip label="›" onPress={() => setDay(addDays(day, 7))} />
      </Row>
      <Row gap={6}>
        {week.map((d) => {
          const sel = d === day;
          const n = open(d);
          return (
            <Pressable key={d} accessibilityLabel={`${prettyDate(d)}, ${n} open tasks`} onPress={() => { tap(); setDay(d); }}
              style={{ flex: 1, alignItems: 'center', gap: 4, paddingVertical: 10, borderRadius: radius.md, borderWidth: 1, borderColor: sel ? colors.accent : d === today ? colors.borderStrong : colors.borderSubtle, backgroundColor: sel ? colors.accentSoft : colors.bgSurface }}>
              <Txt v="caption" color={colors.textTertiary}>{dayShort(d).toUpperCase()}</Txt>
              <Txt v="bodyMStrong">{Number(d.slice(8))}</Txt>
              <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: n ? colors.accentLight : 'transparent' }} />
            </Pressable>
          );
        })}
      </Row>

      {overdue.length > 0 && (
        <Card accent={colors.danger}>
          <Row between><Txt v="hudS" color={colors.danger}>MISSED · {overdue.length}</Txt><Pressable onPress={() => { overdue.forEach((t) => s.rescheduleTask(t.id, today)); }}><Txt v="hudS" color={colors.accentLight}>MOVE ALL TO TODAY</Txt></Pressable></Row>
          {overdue.slice(0, 5).map((t) => <TaskRow key={t.id} task={t} onToggle={() => router.push(`/task/${t.id}` as never)} />)}
          <Txt v="caption" color={colors.textTertiary}>Missed tasks stay in your history. Moving makes a fresh copy for the new day.</Txt>
        </Card>
      )}

      <Card>
        <Input label={day === today ? 'Add a task for today' : `Add to ${prettyDate(day)}`} value={title} onChangeText={setTitle} placeholder="Buy groceries, dentist at 4, finish assignment…" />
        <Row gap={8} style={{ flexWrap: 'wrap' }}>{TASK_CATEGORIES.map((c) => <Chip key={c.id} label={c.label} selected={category === c.id} onPress={() => setCategory(c.id)} />)}</Row>
        <Row gap={8}>
          <Chip label="Priority" selected={priority === 'high'} onPress={() => setPriority('high')} />
          <Chip label="Normal" selected={priority === 'normal'} onPress={() => setPriority('normal')} />
          <View style={{ flex: 1 }} />
          <Button label="Add" style={{ height: 40 }} disabled={!title.trim() || day < today} onPress={() => { s.addTask({ title: title.trim(), priority, category, date: day }); setTitle(''); }} />
        </Row>
      </Card>

      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        <Chip label="All" selected={filter === 'all'} onPress={() => setFilter('all')} />
        {TASK_CATEGORIES.map((c) => <Chip key={c.id} label={c.label} selected={filter === c.id} onPress={() => setFilter(c.id)} />)}
      </Row>
      <SectionHeader title="Priorities" action={`${pri.filter((t) => t.done).length}/${pri.length}`} />
      {pri.length ? pri.map((t) => <TaskRow key={t.id} task={t} onToggle={() => s.toggleTask(t.id)} />) : <Txt v="bodyS" color={colors.textTertiary}>No priorities set.</Txt>}
      <SectionHeader title="Everything else" />
      {rest.length ? rest.map((t) => <TaskRow key={t.id} task={t} onToggle={() => s.toggleTask(t.id)} />) : <Txt v="bodyS" color={colors.textTertiary}>Nothing else planned.</Txt>}
      {day === today && (
        <Card accent={evening ? colors.accent : undefined}>
          <Txt v="headingS">Review the day</Txt>
          <Txt v="bodyS" color={colors.textSecondary}>{done} of {tasks.length} tasks done. What went well, what was hard, what’s next?</Txt>
          <Button label="Do evening check-in" kind={evening ? 'primary' : 'secondary'} onPress={() => router.push('/check-in')} />
        </Card>
      )}
      <Txt v="caption" color={colors.textTertiary} center>Hold a task to edit, move or delete it. Everyday tasks don’t need XP — tasks linked to a goal can earn it.</Txt>
    </Screen>
  );
}
