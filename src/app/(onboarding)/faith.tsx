import { router } from 'expo-router';
import { View } from 'react-native';

import { ChoiceBox, OnboardingStep, PillSelect } from '@/components/onboarding';
import { Txt } from '@/components/ui';
import { FAITHS, PRACTICES } from '@/data/content';
import { nextStep, useDraft } from '@/store/onboarding';

export default function Faith() {
  const d = useDraft();
  const next = () => router.push(nextStep('faith', d.goals) as never);
  return (
    <OnboardingStep step={4} title="Spiritual growth, your way" subtitle="Optional and private. We only suggest practices from the tradition you choose, and never rank them." cta="Continue" onNext={next} secondary="Skip" onSecondary={() => { d.set({ faith: null, practices: [] }); next(); }}>
      <View style={{ gap: 10 }}>
        {FAITHS.map((f) => <ChoiceBox key={f} label={f === 'Not religious' ? 'Not religious — gratitude & purpose' : f} selected={d.faith === f} onPress={() => d.set({ faith: f, practices: [] })} />)}
      </View>
      {d.faith && (
        <>
          <Txt v="headingS">Practices you want to strengthen</Txt>
          <PillSelect options={PRACTICES[d.faith]} selected={d.practices} onToggle={(p) => d.toggle('practices', p, 3)} />
        </>
      )}
    </OnboardingStep>
  );
}
