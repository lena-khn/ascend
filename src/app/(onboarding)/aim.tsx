import { router } from 'expo-router';

import { OnboardingStep } from '@/components/onboarding';
import { Input } from '@/components/ui';
import { nextStep, useDraft } from '@/store/onboarding';

/** Step 4 of 5 (optional): the goal in their own words. It becomes a 90-day goal with a deadline. */
export default function Aim() {
  const d = useDraft();
  const text = d.horizons?.d90 ?? '';
  const go = () => router.push(nextStep('aim') as never);
  return (
    <OnboardingStep step={4} title="What do you want to achieve?" cta={text.trim() ? 'Continue' : 'Skip'} onNext={go}>
      <Input label="Your goal" value={text} placeholder="e.g. Run 5 km without stopping"
        onChangeText={(raw) => { const t = raw.slice(0, 120); d.set({ horizons: { d30: d.horizons?.d30 ?? '', d90: t, d365: d.horizons?.d365 ?? '' }, futureSelf: t }); }} />
    </OnboardingStep>
  );
}
