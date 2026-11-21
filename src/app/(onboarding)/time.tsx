import { router } from 'expo-router';
import { View } from 'react-native';

import { ChoiceBox, OnboardingStep } from '@/components/onboarding';
import { Chip, Row, Txt } from '@/components/ui';
import { COMMITMENTS } from '@/data/goals';
import { nextStep, useDraft } from '@/store/onboarding';
import { colors } from '@/theme';

export default function Time() {
  const d = useDraft();
  return (
    <OnboardingStep step={7} title="How much time can you really give?" subtitle="More time isn’t always better. A plan you keep beats a plan you abandon." cta="Continue" onNext={() => router.push(nextStep('time', d.goals) as never)}>
      <View style={{ gap: 10 }}>
        {COMMITMENTS.map((c) => <ChoiceBox key={c.id} label={c.label} sub={c.sub} selected={d.minutes === c.id} onPress={() => d.set({ minutes: c.id })} />)}
      </View>
      <Txt v="headingS">Roughly how many hours a day are you on your phone?</Txt>
      <Txt v="bodyS" color={colors.textSecondary}>Check your phone’s screen-time settings if you’re not sure.</Txt>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>{[1, 2, 3, 4, 5, 6, 8].map((h) => <Chip key={h} label={h === 8 ? '8+' : `${h}`} selected={d.phoneHours === h} onPress={() => d.set({ phoneHours: h })} />)}</Row>
    </OnboardingStep>
  );
}
