import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Button, Chip, Input, Row, tap, Txt } from '@/components/ui';
import { TASK_CATEGORIES } from '@/components/rows';
import { addDays, dateKey } from '@/lib/dates';
import { useApp, type TaskCategory } from '@/store/app';
import { colors, radius } from '@/theme';

const KINDS: { id: string; label: string; icon: IconName; href?: string }[] = [
  { id: 'task', label: 'Task', icon: 'check' },
  { id: 'habit', label: 'Habit', icon: 'calendar', href: '/habit/new' },
  { id: 'goal', label: 'Goal', icon: 'target', href: '/goal/new' },
  { id: 'checkin', label: 'Check-in', icon: 'message', href: '/check-in' },
];

export default function QuickAdd() {
  const params = useLocalSearchParams<{ type?: string }>();
  const addTask = useApp((s) => s.addTask);
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<'high' | 'normal' | 'low'>('normal');
  const [time, setTime] = useState<string | undefined>();
  const [category, setCategory] = useState<TaskCategory>('personal');
  const [tomorrow, setTomorrow] = useState(false);

  const save = () => {
    if (!title.trim()) return;
    addTask({ title: title.trim(), priority, time, category, date: tomorrow ? addDays(dateKey(), 1) : dateKey() });
    if (router.canGoBack()) router.back(); else router.replace('/');
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} keyboardShouldPersistTaps="handled">
      <Txt v="headingL">Quick add</Txt>
      <Row gap={8}>
        {KINDS.map((k) => (
          <Pressable key={k.id} onPress={() => { tap(); if (k.href) router.replace(k.href as never); }}
            style={{ flex: 1, alignItems: 'center', gap: 6, paddingVertical: 14, borderRadius: radius.lg, backgroundColor: k.id === 'task' ? colors.accentSoft : colors.bgElevated, borderWidth: 1, borderColor: k.id === 'task' ? colors.accent : colors.borderSubtle }}>
            <Icon name={k.icon} size={20} color={k.id === 'task' ? colors.accent : colors.textPrimary} />
            <Txt v="bodyS">{k.label}</Txt>
          </Pressable>
        ))}
      </Row>
      <Input label="Task" value={title} onChangeText={setTitle} placeholder={params.type === 'task' ? 'What needs doing today?' : 'e.g. Email the coach about Saturday'} />
      <Txt v="bodyS" color={colors.textSecondary}>Category</Txt>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>{TASK_CATEGORIES.map((c) => <Chip key={c.id} label={c.label} selected={category === c.id} onPress={() => setCategory(c.id)} />)}</Row>
      <Txt v="bodyS" color={colors.textSecondary}>Day</Txt>
      <Row gap={8}><Chip label="Today" selected={!tomorrow} onPress={() => setTomorrow(false)} /><Chip label="Tomorrow" selected={tomorrow} onPress={() => setTomorrow(true)} /></Row>
      <Txt v="bodyS" color={colors.textSecondary}>Priority</Txt>
      <Row gap={8}>
        {(['high', 'normal', 'low'] as const).map((p) => <Chip key={p} label={p === 'high' ? 'Priority' : p === 'normal' ? 'Normal' : 'Low'} selected={priority === p} onPress={() => setPriority(p)} />)}
      </Row>
      <Txt v="bodyS" color={colors.textSecondary}>When (optional)</Txt>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {['09:00', '12:00', '15:00', '18:00', '21:00'].map((t) => <Chip key={t} label={t} selected={time === t} onPress={() => setTime(time === t ? undefined : t)} />)}
      </Row>
      <View style={{ gap: 8, marginTop: 8 }}>
        <Button label="Add task" onPress={save} disabled={!title.trim()} />
        <Txt v="caption" color={colors.textTertiary} center>Everyday tasks are just for getting things done — no XP needed. Tasks linked to a goal can earn XP (up to 8 a day, not right after adding).</Txt>
      </View>
    </ScrollView>
  );
}
