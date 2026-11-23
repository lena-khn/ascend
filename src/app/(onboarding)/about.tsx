import { router } from 'expo-router';
import { useEffect } from 'react';

import { Grid, GridCard, OnboardingStep } from '@/components/onboarding';
import { markOnce } from '@/lib/journey-metrics';
import { AREAS, areasFromGoals, goalsFromAreas, nextStep, useDraft } from '@/store/onboarding';
import { colors } from '@/theme';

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
    <OnboardingStep step={1} title="What do you want to improve?" cta={picked.length ? 'Continue' : 'Pick at least one'} disabled={!picked.length}
      onNext={() => router.push(nextStep('about') as never)}>
      <Grid>
        {AREAS.map((a) => <GridCard key={a.id} title={a.label} icon={a.icon} color={colors.accentLight} selected={picked.includes(a.id)} onPress={() => toggle(a.id)} height={88} />)}
      </Grid>
    </OnboardingStep>
  );
}
