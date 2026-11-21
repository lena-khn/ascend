import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { TASK_CATEGORIES } from '@/components/rows';
import { Button, Card, Chip, Empty, Input, Row, Screen, TopBar, Txt } from '@/components/ui';
import { addDays, dateKey, prettyDate } from '@/lib/dates';
import { useApp, type Task, type TaskCategory } from '@/store/app';
import { colors } from '@/theme';

const TIMES = ['08:00', '09:00', '12:00', '15:00', '18:00', '21:00'];

/** Edit an everyday task: name, category, priority, day, time, note — or move or delete it. */
export default function EditTask() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useApp();
  const t = s.tasks.find((x) => x.id === id);
  const [title, setTitle] = useState(t?.title ?? '');
  const [note, setNote] = useState(t?.note ?? '');
  const [category, setCategory] = useState<TaskCategory | undefined>(t?.category);
  const [priority, setPriority] = useState<Task['priority']>(t?.priority ?? 'normal');
  const [date, setDate] = useState(t?.date ?? dateKey());
  const [time, setTime] = useState<string | undefined>(t?.time);
  const [sub, setSub] = useState('');
  if (!t) return <Screen><TopBar /><Empty icon="check" title="Task not found" body="It may have been deleted." /></Screen>;

  const today = dateKey();
  if (t.done) {
    return (
      <Screen footer={<Button label="Request a correction" kind="ghost" onPress={() => router.push(`/correct?kind=task&id=${t.id}`)} />}>
        <TopBar title="Task" />
        <Txt v="displayM">{t.title}</Txt>
        <Card><Txt v="bodyM" color={colors.textSecondary}>Completed {t.doneAt ? `${prettyDate(dateKey(new Date(t.doneAt)))} at ${new Date(t.doneAt).toTimeString().slice(0, 5)}` : ''}. Completed tasks are locked so your history stays honest.</Txt></Card>
      </Screen>
    );
  }

  const past = t.date < today;
  const save = () => {
    if (!title.trim()) return;
    if (past) s.rescheduleTask(t.id, date < today ? today : date);
    else s.editTask(t.id, { title: title.trim(), note: note.trim() || undefined, category, priority, date: date < today ? today : date, time });
    router.back();
  };
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));

  return (
    <Screen footer={<><Button label={past ? 'Move to the selected day' : 'Save'} onPress={save} disabled={!title.trim()} /><Button label="Delete task" kind="ghost" onPress={() => { s.removeTask(t.id); router.back(); }} /></>}>
      <TopBar title={past ? 'Missed task' : 'Edit task'} />
      {past && <Card><Txt v="bodyS" color={colors.textSecondary}>This was planned for {prettyDate(t.date)} and stays in your history as missed. Pick a day to do it again.</Txt></Card>}
      {!past && (
        <>
          <Input label="Task" value={title} onChangeText={setTitle} />
          <Txt v="bodyS" color={colors.textSecondary}>Category</Txt>
          <Row gap={8} style={{ flexWrap: 'wrap' }}>{TASK_CATEGORIES.map((c) => <Chip key={c.id} label={c.label} selected={category === c.id} onPress={() => setCategory(c.id)} />)}</Row>
          <Txt v="bodyS" color={colors.textSecondary}>Priority</Txt>
          <Row gap={8}>{(['high', 'normal', 'low'] as const).map((p) => <Chip key={p} label={p === 'high' ? 'Priority' : p === 'normal' ? 'Normal' : 'Low'} selected={priority === p} onPress={() => setPriority(p)} />)}</Row>
        </>
      )}
      <Txt v="bodyS" color={colors.textSecondary}>Day</Txt>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>{days.map((d, i) => <Chip key={d} label={i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : prettyDate(d).slice(0, 3) + ' ' + d.slice(8)} selected={date === d} onPress={() => setDate(d)} />)}</Row>
      {!past && (
        <>
          <Txt v="bodyS" color={colors.textSecondary}>Time (optional)</Txt>
          <Row gap={8} style={{ flexWrap: 'wrap' }}>{TIMES.map((x) => <Chip key={x} label={x} selected={time === x} onPress={() => setTime(time === x ? undefined : x)} />)}</Row>
          <Txt v="bodyS" color={colors.textSecondary}>Steps</Txt>
          {(t.subtasks ?? []).map((x) => (
            <Chip key={x.id} label={`${x.done ? '✓ ' : ''}${x.title}`} selected={x.done} onPress={() => s.toggleSubtask(t.id, x.id)} />
          ))}
          <Row gap={8}>
            <View style={{ flex: 1 }}><Input label="Add a step" value={sub} onChangeText={setSub} placeholder="e.g. Outline the essay" /></View>
            <Button label="Add" style={{ height: 52, marginTop: 24 }} disabled={!sub.trim()} onPress={() => { s.addSubtask(t.id, sub.trim()); setSub(''); }} />
          </Row>
          <Input label="Note (optional)" value={note} onChangeText={setNote} multiline placeholder="Anything to remember" />
        </>
      )}
    </Screen>
  );
}
