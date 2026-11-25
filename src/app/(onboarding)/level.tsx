import { router } from 'expo-router';
import { View } from 'react-native';

import { OnboardingStep, OptionRow, RangeSelect } from '@/components/onboarding';
import { Txt } from '@/components/ui';
import { AGE_RANGES } from '@/data/goals';
import { nextStep, useDraft } from '@/store/onboarding';
import { colors } from '@/theme';

const LEVELS = [
  { id: 'beginner', label: 'Beginner', sub: 'Just starting', study: 'new', icon: 'sun' },
  { id: 'intermediate', label: 'Intermediate', sub: 'Some routine already', study: 'some', icon: 'bolt' },
  { id: 'advanced', label: 'Advanced', sub: 'Ready to push', study: 'advanced', icon: 'flame' },
] as const;

/** Step 2 of 5: starting level (and age, which keeps plans and features safe for under-18s). */
export default function Level() {
  const d = useDraft();
  return (
    <OnboardingStep step={2} title="What’s your level?" cta="Continue" disabled={!d.age} onNext={() => router.push(nextStep('level') as never)}>
      <View style={{ gap: 10 }}>
        {LEVELS.map((l) => (
          <OptionRow key={l.id} label={l.label} sub={l.sub} icon={l.icon} selected={d.fitness.level === l.id}
            onPress={() => { d.setIn('fitness', { level: l.id }); d.setIn('study', { level: l.study }); }} />
        ))}
      </View>
      <View style={{ marginTop: 8 }}>
        <RangeSelect label="Your age" note="Only used to shape your plan" options={AGE_RANGES} value={d.age || null} onChange={(v) => d.set({ age: v })} />
      </View>
      {d.age === '13–17' && <Txt v="bodyS" color={colors.textSecondary}>Your plan stays age-appropriate.</Txt>}
    </OnboardingStep>
  );
}
