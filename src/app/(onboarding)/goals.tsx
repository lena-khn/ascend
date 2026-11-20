import { router } from 'expo-router';

import { Grid, GridCard, OnboardingStep } from '@/components/onboarding';
import { Input, Txt } from '@/components/ui';
import { GOALS } from '@/data/goals';
import { nextStep, useDraft } from '@/store/onboarding';
import { colors } from '@/theme';

export default function Goals() {
  const d = useDraft();
  return (
    <OnboardingStep step={2} title="What do you want to achieve?" subtitle="Pick as many as you like. We’ll start you on the ones that matter most." cta={d.goals.length ? `Continue · ${d.goals.length} selected` : 'Pick at least one'} disabled={!d.goals.length} onNext={() => router.push(nextStep('goals', d.goals) as never)}>
      <Grid>
        {GOALS.map((g) => <GridCard key={g.id} title={g.name} icon={g.icon} color={colors.accentLight} selected={d.goals.includes(g.id)} onPress={() => d.toggle('goals', g.id)} />)}
      </Grid>
      <Input label="Something else? (optional)" value={d.customGoal} onChangeText={(t) => d.set({ customGoal: t })} placeholder="e.g. Learn to swim" />
      {d.goals.length > 5 && <Txt v="bodyS" color={colors.textSecondary}>That’s a lot at once. Your plan will start with fewer daily actions and add more as habits stick.</Txt>}
    </OnboardingStep>
  );
}
