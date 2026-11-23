import { useEffect } from 'react';
import { View } from 'react-native';

import { ChoiceBox, OnboardingStep, PillSelect } from '@/components/onboarding';
import { Chip, Row, Txt } from '@/components/ui';
import type { Equipment } from '@/data/training';
import { loadDetails, saveDetails } from '@/lib/plan-details';
import { useDraft } from '@/store/onboarding';
import { colors } from '@/theme';

const EQUIP: { id: Equipment; label: string }[] = [
  { id: 'none', label: 'Nothing' }, { id: 'dumbbells', label: 'Dumbbells' }, { id: 'bar', label: 'Pull-up bar' }, { id: 'bands', label: 'Bands' }, { id: 'barbell', label: 'Barbell' }, { id: 'machines', label: 'Gym machines' },
];

/** Training setup, asked when someone opens their workout (not during onboarding). */
export default function AssessFitness() {
  useEffect(loadDetails, []);
  const d = useDraft();
  const f = d.fitness;
  const labels = EQUIP.filter((e) => f.equipment.includes(e.id)).map((e) => e.label);
  return (
    <OnboardingStep step={0} title="Your training" cta="Save" onNext={() => saveDetails('trainingSetAt')}>
      <Txt v="headingS">Experience</Txt>
      <View style={{ gap: 10 }}>
        {([['beginner', 'Beginner', 'New or returning after a long break'], ['intermediate', 'Intermediate', '6+ months of regular training'], ['advanced', 'Advanced', 'Years of structured training']] as const).map(([id, l, sub]) => (
          <ChoiceBox key={id} label={l} sub={sub} selected={f.level === id} onPress={() => d.setIn('fitness', { level: id })} />
        ))}
      </View>
      <Txt v="headingS">Where do you train?</Txt>
      <Row gap={8}>
        <Chip label="At home" selected={f.place === 'home'} onPress={() => d.setIn('fitness', { place: 'home' })} />
        <Chip label="At a gym" selected={f.place === 'gym'} onPress={() => d.setIn('fitness', { place: 'gym', equipment: [...new Set([...f.equipment, 'dumbbells', 'barbell', 'machines'])] as Equipment[] })} />
      </Row>
      <Txt v="headingS">Equipment you have</Txt>
      <PillSelect options={EQUIP.map((e) => e.label)} selected={labels} onToggle={(label) => {
        const id = EQUIP.find((e) => e.label === label)!.id;
        d.setIn('fitness', { equipment: f.equipment.includes(id) ? f.equipment.filter((x) => x !== id) : [...f.equipment, id] });
      }} />
      <Txt v="headingS">Days per week you can train</Txt>
      <Row gap={8}>{[2, 3, 4, 5, 6].map((n) => <Chip key={n} label={`${n}`} selected={f.days === n} onPress={() => d.setIn('fitness', { days: n })} />)}</Row>
      <Txt v="bodyS" color={colors.textSecondary}>Pain or an injury? Skip that exercise and see a professional.</Txt>
    </OnboardingStep>
  );
}
