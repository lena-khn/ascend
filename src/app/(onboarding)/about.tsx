import { router } from 'expo-router';
import { useEffect } from 'react';

import { OnboardingStep, PillToggles } from '@/components/onboarding';
import { markOnce } from '@/lib/journey-metrics';
import { AREAS, areasFromGoals, goalsFromAreas, nextStep, useDraft } from '@/store/onboarding';

const REACT = (n: number) => (n === 0 ? null : n === 1 ? 'One focus. Simple and strong.' : n <= 3 ? `${n} areas. A good mix.` : `${n} areas. Ambitious — you can change these any time.`);

/** Step 1 of 5: what to improve. (Route name kept as /about so every existing link still lands here.) */
export default function Improve() {
  const d = useDraft();
  useEffect(() => { markOnce('onboardingStartedAt'); }, []);
  const picked = areasFromGoals(d.goals);
  const toggle = (id: string) => {
    const next = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id];
    d.set({ goals: goalsFromAreas(next) });
  };
  return (
    <OnboardingStep step={1} title="What do you want to improve?" subtitle="Pick as many as you like." reaction={REACT(picked.length)} cta={picked.length ? 'Continue' : 'Pick at least one'} disabled={!picked.length}
      onNext={() => router.push(nextStep('about') as never)}>
      <PillToggles items={AREAS} selected={picked} onToggle={toggle} />
    </OnboardingStep>
  );
}
