import { router } from 'expo-router';
import { View } from 'react-native';

import { ChoiceList, OnboardingStep, RangeSelect } from '@/components/onboarding';
import { Txt } from '@/components/ui';
import { AGE_RANGES } from '@/data/goals';
import { nextStep, useDraft } from '@/store/onboarding';
import { colors } from '@/theme';

const LEVELS = [
  { id: 'beginner', label: 'Beginner', sub: 'Just starting', study: 'new', icon: 'sun', react: 'We’ll start small and build up.' },
  { id: 'intermediate', label: 'Intermediate', sub: 'Some routine already', study: 'some', icon: 'bolt', react: 'We’ll build on what you already do.' },
  { id: 'advanced', label: 'Advanced', sub: 'Ready to push', study: 'advanced', icon: 'flame', react: 'We’ll keep the bar high.' },
] as const;

/** Step 2 of 5: starting level (and age, which keeps plans and features safe for under-18s). */
export default function Level() {
  const d = useDraft();
  return (
    <OnboardingStep step={2} title="What’s your level?" reaction={LEVELS.find((l) => l.id === d.fitness.level)?.react} cta="Continue" disabled={!d.age} onNext={() => router.push(nextStep('level') as never)}>
      <ChoiceList items={LEVELS} value={(d.fitness.level as (typeof LEVELS)[number]['id']) ?? null}
        onChange={(id) => { const l = LEVELS.find((x) => x.id === id)!; d.setIn('fitness', { level: l.id }); d.setIn('study', { level: l.study }); }} />
      <View style={{ marginTop: 8 }}>
        <RangeSelect label="Your age" note="Only used to shape your plan" options={AGE_RANGES} value={d.age || null} onChange={(v) => d.set({ age: v })} />
      </View>
      {d.age === '13–17' && <Txt v="bodyS" color={colors.textSecondary}>Your plan stays age-appropriate.</Txt>}
    </OnboardingStep>
  );
}
