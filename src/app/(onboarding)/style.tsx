import { router } from 'expo-router';
import { ChoiceList, OnboardingStep } from '@/components/onboarding';
import { useDraft } from '@/store/onboarding';

const STYLES = [
  { id: 'supportive', label: 'Friendly', sub: 'Encouraging, celebrates small wins', icon: 'heart', react: 'Nice. Expect a cheer when you show up.' },
  { id: 'direct', label: 'Direct', sub: 'Short, honest, challenging', icon: 'bolt', react: 'Got it. No fluff.' },
  { id: 'calm', label: 'Balanced', sub: 'Steady, no pressure', icon: 'sun', react: 'Steady it is.' },
] as const;

/** Step 5 of 5 (optional): how the app talks to you. */
export default function Style() {
  const d = useDraft();
  return (
    <OnboardingStep step={5} title="How should ASCEND talk to you?" reaction={STYLES.find((x) => x.id === d.coach)?.react} cta="Build my journey" onNext={() => router.push('/building' as never)}>
      <ChoiceList items={STYLES} value={(STYLES.find((x) => x.id === d.coach)?.id) ?? null} onChange={(id) => d.set({ coach: id })} />
    </OnboardingStep>
  );
}
