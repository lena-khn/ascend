import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { OptionRow } from '@/components/onboarding';
import { Button, Card, Screen, TopBar, Txt } from '@/components/ui';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

const REASONS = ['I tapped it by mistake', 'I marked the wrong mission', 'I didn’t actually finish it'];

/** Transparent correction: the completion is undone, its XP removed, and the change logged. */
export default function Correct() {
  const { kind, id, date } = useLocalSearchParams<{ kind: 'habit' | 'task'; id: string; date?: string }>();
  const s = useApp();
  const [reason, setReason] = useState<string | null>(null);
  const label = kind === 'task' ? s.tasks.find((t) => t.id === id)?.title : s.habits.find((h) => h.id === id)?.title;
  return (
    <Screen footer={<Button label="Request correction" disabled={!reason} onPress={() => { if (kind === 'task') s.correctTask(id, reason!); else s.correctHabit(id, reason!, date); router.back(); }} />}>
      <TopBar title="Correction" />
      <Txt v="displayM">Undo “{label ?? 'this'}”?</Txt>
      <Txt v="bodyM" color={colors.textSecondary}>Completions are locked so progress stays real. If it was a genuine mistake, we’ll remove the XP and record the correction in your history. Only today’s check-ins (and yesterday’s late log) can be corrected.</Txt>
      {REASONS.map((r) => <OptionRow key={r} label={r} selected={reason === r} onPress={() => setReason(r)} />)}
      <Card><Txt v="bodyS" color={colors.textSecondary}>Corrections so far: {s.corrections.length}. They’re visible in your daily report.</Txt></Card>
    </Screen>
  );
}
