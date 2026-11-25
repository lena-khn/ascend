import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Field, SetbackResponse, TriggerForm } from '@/components/break';
import { Button, Card, Screen, TopBar, Txt } from '@/components/ui';
import { canMark, type TriggerInfo } from '@/lib/break-core';
import { addDays, dateKey } from '@/lib/dates';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

/** Record a setback honestly, understand the trigger, get one next step. Never a punishment. */
export default function Setback() {
  const { habit, date } = useLocalSearchParams<{ habit: string; date?: string }>();
  const h = useApp((s) => s.breaks.habits.find((x) => x.id === habit));
  const logBreak = useApp((s) => s.logBreak);
  const today = dateKey();
  const day = date && h && canMark(h, date, today) ? date : today;
  const [trigger, setTrigger] = useState<TriggerInfo>({ emotions: [] });
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState(false);

  if (!h) return <Screen><TopBar title="Setback" /><Txt v="bodyM">This habit no longer exists.</Txt></Screen>;

  if (saved) {
    return (
      <Screen>
        <TopBar title="Setback" />
        <SetbackResponse habitId={h.id} trigger={trigger} onDone={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen footer={<Button label="Record honestly" onPress={() => { logBreak({ habitId: h.id, kind: 'setback', trigger, note, date: day }); setSaved(true); }} />}>
      <TopBar title="Setback" />
      <Card>
        <Txt v="headingM">{h.title}</Txt>
        <Txt v="bodyM" color={colors.textSecondary}>{day === addDays(today, -1) ? 'Yesterday' : 'Today'} didn’t go as planned. That’s part of changing a habit, not the end of it. Let’s understand what happened.</Txt>
      </Card>
      <TriggerForm value={trigger} onChange={setTrigger} />
      <Field value={note} onChangeText={setNote} placeholder="What happened? (private, optional)" multiline />
    </Screen>
  );
}
