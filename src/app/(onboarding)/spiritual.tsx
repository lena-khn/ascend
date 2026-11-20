import { router } from 'expo-router';
import { View } from 'react-native';

import { OnboardingStep, OptionRow } from '@/components/onboarding';
import { FAITHS } from '@/data/content';
import { useDraft } from '@/store/onboarding';
import { pillarColors } from '@/theme';

export default function Spiritual() {
  const { faith, set } = useDraft();
  return (
    <OnboardingStep
      step={2}
      title="Spiritual growth, your way"
      subtitle="Optional. Pick a tradition so we only suggest practices that fit. Private by default, never ranked."
      cta="Continue"
      onNext={() => router.push('/path')}
      secondary="Skip for now"
      onSecondary={() => { set({ faith: null }); router.push('/path'); }}>
      <View style={{ gap: 8 }}>
        {FAITHS.map((f) => (
          <OptionRow key={f} label={f === 'Not religious' ? 'Not religious — mindfulness, gratitude, purpose' : f} selected={faith === f} onPress={() => set({ faith: f })} color={pillarColors.spirit} />
        ))}
      </View>
    </OnboardingStep>
  );
}
