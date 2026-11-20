import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { OptionRow } from '@/components/onboarding';
import { Button, Chip, Input, Row, Screen, TopBar, Txt } from '@/components/ui';
import { useApp, type Routine } from '@/store/app';
import { colors } from '@/theme';

const KINDS: { id: Routine['kind']; label: string; time: string }[] = [
  { id: 'morning', label: 'Morning', time: '06:30' }, { id: 'night', label: 'Night', time: '21:30' }, { id: 'gym', label: 'Gym', time: '18:00' },
  { id: 'study', label: 'Study', time: '16:00' }, { id: 'work', label: 'Work', time: '09:00' }, { id: 'custom', label: 'Custom', time: '12:00' },
];

export default function NewRoutine() {
  const habits = useApp((s) => s.habits);
  const addRoutine = useApp((s) => s.addRoutine);
  const [kind, setKind] = useState<Routine['kind']>('morning');
  const [name, setName] = useState('Morning routine');
  const [ids, setIds] = useState<string[]>([]);
  const k = KINDS.find((x) => x.id === kind)!;

  return (
    <Screen footer={<Button label="Create routine" disabled={!name.trim() || !ids.length} onPress={() => { addRoutine({ name: name.trim(), kind, time: k.time, habitIds: ids }); router.back(); }} />}>
      <TopBar title="New routine" />
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {KINDS.map((x) => <Chip key={x.id} label={x.label} selected={kind === x.id} onPress={() => { setKind(x.id); setName(`${x.label} routine`); }} />)}
      </Row>
      <Input label="Name" value={name} onChangeText={setName} />
      <Txt v="headingS">Steps</Txt>
      <Txt v="bodyS" color={colors.textSecondary}>Pick habits in the order you do them. Finishing them all earns +20 XP.</Txt>
      <View style={{ gap: 8 }}>
        {habits.map((h) => <OptionRow key={h.id} label={h.title} sub={h.time} selected={ids.includes(h.id)} onPress={() => setIds(ids.includes(h.id) ? ids.filter((x) => x !== h.id) : [...ids, h.id])} />)}
      </View>
      {habits.length === 0 && <Button label="Create a habit first" kind="secondary" onPress={() => router.push('/habit/new')} />}
    </Screen>
  );
}
