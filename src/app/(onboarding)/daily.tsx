import { router } from 'expo-router';
import { View } from 'react-native';

import { ChoiceBox, OnboardingStep } from '@/components/onboarding';
import { nextStep, useDraft } from '@/store/onboarding';

const TIMES = [
  { m: 15, label: '15 minutes', sub: 'Small and steady' },
  { m: 30, label: '30 minutes', sub: 'A solid start' },
  { m: 45, label: '45 minutes', sub: 'Room to grow' },
  { m: 60, label: '60+ minutes', sub: 'Big season' },
];

/** Step 3 of 5: daily time. */
export default function Daily() {
  const d = useDraft();
  return (
    <OnboardingStep step={3} title="How much time a day?" cta="Continue" onNext={() => router.push(nextStep('daily') as never)}>
      <View style={{ gap: 10 }}>
        {TIMES.map((t) => <ChoiceBox key={t.m} label={t.label} sub={t.sub} selected={d.minutes === t.m || (t.m === 60 && d.minutes > 60)} onPress={() => d.set({ minutes: t.m })} />)}
      </View>
    </OnboardingStep>
  );
}
