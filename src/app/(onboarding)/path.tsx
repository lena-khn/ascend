import { router } from 'expo-router';

import { Grid, GridCard, OnboardingStep } from '@/components/onboarding';
import { PATHS } from '@/data/content';
import { useDraft } from '@/store/onboarding';
import { pillarColors } from '@/theme';

export default function ChoosePath() {
  const { paths, toggle } = useDraft();
  const names = PATHS.filter((p) => paths.includes(p.id)).map((p) => p.name.replace('The ', ''));
  return (
    <OnboardingStep step={3} title="Choose your training path" subtitle="The real skills behind the heroes you admire. Combine up to two." cta={names.length ? `Continue · ${names.join(' + ')}` : 'Pick a path'} disabled={!paths.length} onNext={() => router.push('/time')}>
      <Grid>
        {PATHS.map((p) => (
          <GridCard key={p.id} title={p.name} sub={p.short} icon={p.icon} color={pillarColors[p.pillar]} selected={paths.includes(p.id)} onPress={() => toggle('paths', p.id, 2)} height={150} />
        ))}
      </Grid>
    </OnboardingStep>
  );
}
