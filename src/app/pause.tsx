import { router } from 'expo-router';
import { useState } from 'react';

import { OptionRow } from '@/components/onboarding';
import { Button, Chip, Row, Screen, TopBar, Txt } from '@/components/ui';
import { colors } from '@/theme';
import { useApp } from '@/store/app';

export default function Pause() {
  const pauseDays = useApp((s) => s.pauseDays);
  const [reason, setReason] = useState('Illness');
  const [days, setDays] = useState(2);
  return (
    <Screen footer={<Button label={`Pause for ${days} day${days > 1 ? 's' : ''}`} onPress={() => { pauseDays(days); router.back(); }} />}>
      <TopBar title="Pause" />
      <Txt v="displayM">Rest is not failure.</Txt>
      <Txt v="bodyM" color={colors.textSecondary}>Paused days have no missions, nothing counts as missed, and your streak is safe. Resume any time.</Txt>
      {['Illness', 'Injury', 'Emergency', 'Planned rest'].map((r) => <OptionRow key={r} label={r} selected={reason === r} onPress={() => setReason(r)} />)}
      <Row gap={8}>{[1, 2, 3, 5, 7].map((d) => <Chip key={d} label={`${d} day${d > 1 ? 's' : ''}`} selected={days === d} onPress={() => setDays(d)} />)}</Row>
    </Screen>
  );
}
