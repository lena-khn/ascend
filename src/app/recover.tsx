import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { OptionRow } from '@/components/onboarding';
import { Button, Card, Emblem, Orb, Screen, TopBar, Txt } from '@/components/ui';
import { prettyDate } from '@/lib/dates';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

const MISSIONS = [
  { t: '10 push-ups or squats', s: '2 minutes' },
  { t: 'Read 5 pages', s: '5 minutes' },
  { t: 'Tidy one surface', s: '5 minutes' },
  { t: '5 minutes of slow breathing', s: '5 minutes' },
  { t: 'Plan tomorrow in 3 lines', s: '3 minutes' },
];

export default function Recover() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const recoverDay = useApp((s) => s.recoverDay);
  const [pick, setPick] = useState<number | null>(null);
  return (
    <Screen orbs={<Orb size={420} color={colors.accent} opacity={0.3} style={{ left: 40, top: -120 }} />} footer={<Button label="I did it — recover the day" disabled={pick === null} onPress={() => { if (date) recoverDay(date); router.back(); }} />}>
      <TopBar title="Comeback" />
      <View style={{ alignItems: 'center', gap: 12 }}>
        <Emblem size={48} />
        <Txt v="displayM" center>Missing a day is normal.</Txt>
        <Txt v="bodyM" color={colors.textSecondary} center>{date ? prettyDate(date) : 'Yesterday'} slipped. Do one small thing now and it counts toward your streak and consistency. What matters is not missing twice.</Txt>
      </View>
      <View style={{ gap: 8 }}>
        {MISSIONS.map((m, i) => <OptionRow key={m.t} label={m.t} sub={m.s} icon="refresh" selected={pick === i} onPress={() => setPick(i)} />)}
      </View>
      <Card><Txt v="bodyS" color={colors.textSecondary}>You can recover a day up to 2 days later. +15 XP. No shame, no penalty.</Txt></Card>
    </Screen>
  );
}
