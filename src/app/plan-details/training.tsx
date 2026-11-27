import { useState } from 'react';
import { View } from 'react-native';

import { GoalChip, PlanOption, PlanQuestion } from '@/components/plan-setup';
import { Button, Chip, Row, Screen, TopBar, Txt } from '@/components/ui';
import type { Equipment } from '@/data/training';
import { currentAssessment, saveDetails } from '@/lib/plan-details';
import { colors } from '@/theme';

const EQUIP: { id: Equipment; label: string }[] = [
  { id: 'none', label: 'Nothing' }, { id: 'dumbbells', label: 'Dumbbells' }, { id: 'bar', label: 'Pull-up bar' }, { id: 'bands', label: 'Bands' }, { id: 'barbell', label: 'Barbell' }, { id: 'machines', label: 'Gym machines' },
];
const LEVELS = [['beginner', 'Beginner', 'New or returning after a long break'], ['intermediate', 'Intermediate', '6+ months of regular training'], ['advanced', 'Advanced', 'Years of structured training']] as const;

/** Training details for your plan. Its own screen (not part of onboarding). */
export default function TrainingDetails() {
  const [a, setA] = useState(currentAssessment);
  const f = a.fitness;
  const setF = (p: Partial<typeof f>) => setA({ ...a, fitness: { ...f, ...p } });
  return (
    <Screen footer={<Button label="Save" onPress={() => saveDetails('trainingSetAt', a)} />}>
      <TopBar title="Training details" />
      <PlanQuestion title="Your training" sub="Fits your plan’s workouts to where and how you train." />
      <Txt v="headingS">Experience</Txt>
      <View style={{ gap: 8 }}>
        {LEVELS.map(([id, l, sub]) => <PlanOption key={id} label={l} sub={sub} selected={f.level === id} onPress={() => setF({ level: id })} />)}
      </View>
      <Txt v="headingS">Where do you train?</Txt>
      <Row gap={8}>
        <Chip label="At home" selected={f.place === 'home'} onPress={() => setF({ place: 'home' })} />
        <Chip label="At a gym" selected={f.place === 'gym'} onPress={() => setF({ place: 'gym', equipment: [...new Set([...f.equipment, 'dumbbells', 'barbell', 'machines'])] as Equipment[] })} />
      </Row>
      <Txt v="headingS">Equipment you have</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {EQUIP.map((e) => <GoalChip key={e.id} label={e.label} icon="dumbbell" selected={f.equipment.includes(e.id)} onPress={() => setF({ equipment: f.equipment.includes(e.id) ? f.equipment.filter((x) => x !== e.id) : [...f.equipment, e.id] })} />)}
      </View>
      <Txt v="headingS">Days per week you can train</Txt>
      <Row gap={8}>{[2, 3, 4, 5, 6].map((n) => <Chip key={n} label={`${n}`} selected={f.days === n} onPress={() => setF({ days: n })} />)}</Row>
      <Txt v="bodyS" color={colors.textSecondary}>Pain or an injury? Skip that exercise and see a professional.</Txt>
    </Screen>
  );
}
