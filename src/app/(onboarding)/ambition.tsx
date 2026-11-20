import { router } from 'expo-router';

import { OnboardingStep, PillSelect } from '@/components/onboarding';
import { Input, Txt } from '@/components/ui';
import { BLOCKERS } from '@/data/goals';
import { nextStep, useDraft } from '@/store/onboarding';
import { colors } from '@/theme';

export default function Ambition() {
  const d = useDraft();
  return (
    <OnboardingStep step={5} title="Who do you want to become?" subtitle="In your own words. This stays private and shows up when you need a reminder." cta="Continue" onNext={() => router.push(nextStep('ambition', d.goals) as never)}>
      <Input label="A year from now, I am…" value={d.futureSelf} onChangeText={(t) => d.set({ futureSelf: t })} multiline placeholder="Strong, calm, reading every day, and proud of how I spend my time." />
      <Txt v="displayM" style={{ marginTop: 8 }}>What’s holding you back?</Txt>
      <Txt v="bodyM" color={colors.textSecondary}>Be honest. Your plan is built around these.</Txt>
      <PillSelect options={BLOCKERS} selected={d.blockers} onToggle={(b) => d.toggle('blockers', b)} />
    </OnboardingStep>
  );
}
