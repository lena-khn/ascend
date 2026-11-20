import { router } from 'expo-router';
import { useState } from 'react';

import { Button, Card, Input, Screen, TopBar, Txt } from '@/components/ui';
import { dateKey } from '@/lib/dates';
import { XP } from '@/lib/xp';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

export default function CheckIn() {
  const s = useApp();
  const existing = s.checkIns.find((c) => c.date === dateKey());
  const [completed, setCompleted] = useState(existing?.completed ?? '');
  const [struggled, setStruggled] = useState(existing?.struggled ?? '');
  const [win, setWin] = useState(existing?.win ?? '');
  const [next, setNext] = useState(existing?.next ?? '');
  const ok = completed.trim().length > 2;

  return (
    <Screen footer={<Button label={existing ? 'Update check-in' : `Post check-in · +${XP.checkIn} XP`} disabled={!ok} onPress={() => { s.addCheckIn({ completed: completed.trim(), struggled: struggled.trim(), win: win.trim(), next: next.trim() }); router.back(); }} />}>
      <TopBar title="Daily check-in" />
      <Txt v="bodyM" color={colors.textSecondary}>Two minutes. Honest beats impressive. {s.arc?.shareWithGroup ? 'Your accountability group sees this.' : 'Only you see this.'}</Txt>
      <Input label="What I completed" value={completed} onChangeText={setCompleted} placeholder="Gym, 12 pages, 2 study blocks" multiline />
      <Input label="What I struggled with" value={struggled} onChangeText={setStruggled} placeholder="Scrolled for an hour after dinner" multiline />
      <Input label="Biggest win" value={win} onChangeText={setWin} placeholder="Woke up at 6:30 without snoozing" />
      <Input label="Next priority" value={next} onChangeText={setNext} placeholder="Phone outside the bedroom tonight" />
      <Card><Txt v="bodyS" color={colors.textSecondary}>Missed today? Say so. Tomorrow’s comeback counts.</Txt></Card>
    </Screen>
  );
}
