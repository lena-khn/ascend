import { router } from 'expo-router';
import { ChoiceList, OnboardingStep } from '@/components/onboarding';
import { nextStep, useDraft } from '@/store/onboarding';

const TIMES = [
  { id: 15, label: '15 minutes', sub: 'Small and steady' },
  { id: 30, label: '30 minutes', sub: 'A solid start' },
  { id: 45, label: '45 minutes', sub: 'Room to grow' },
  { id: 60, label: '60+ minutes', sub: 'Big season' },
] as const;
const week = (m: number) => (m >= 60 ? 'That’s 7+ hours a week. Big season.' : `That’s about ${Math.round((m * 7) / 60)} hours a week.`);

/** Step 3 of 5: daily time. */
export default function Daily() {
  const d = useDraft();
  return (
    <OnboardingStep step={3} title="How much time a day?" subtitle="Be honest — a plan you can keep beats a big one." reaction={d.minutes ? week(d.minutes) : null} cta="Continue" onNext={() => router.push(nextStep('daily') as never)}>
      <ChoiceList items={TIMES} value={d.minutes > 60 ? 60 : ((TIMES.find((t) => t.id === d.minutes)?.id ?? null))} onChange={(m) => d.set({ minutes: m })} />
    </OnboardingStep>
  );
}
