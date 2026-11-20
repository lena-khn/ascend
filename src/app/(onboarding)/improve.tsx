import { router } from 'expo-router';

import { Grid, GridCard, OnboardingStep } from '@/components/onboarding';
import { AREAS } from '@/data/content';
import { useDraft } from '@/store/onboarding';
import { pillarColors } from '@/theme';

export default function Improve() {
  const { areas, toggle } = useDraft();
  const next = () => router.push(areas.includes('spiritual') ? '/spiritual' : '/path');
  return (
    <OnboardingStep step={1} title="What do you want to improve?" subtitle="Pick up to 3 to start. You can add more any time." cta={areas.length ? `Continue · ${areas.length} selected` : 'Pick at least one'} disabled={!areas.length} onNext={next}>
      <Grid>
        {AREAS.map((a) => (
          <GridCard key={a.id} title={a.name} icon={a.icon} color={pillarColors[a.pillar]} selected={areas.includes(a.id)} onPress={() => toggle('areas', a.id, 3)} />
        ))}
      </Grid>
    </OnboardingStep>
  );
}
