import { router } from 'expo-router';
import { View } from 'react-native';

import { OnboardingStep, OptionRow } from '@/components/onboarding';
import { useDraft } from '@/store/onboarding';

const STYLES = [
  { id: 'supportive', label: 'Friendly', sub: 'Encouraging, celebrates small wins', icon: 'heart' },
  { id: 'direct', label: 'Direct', sub: 'Short, honest, challenging', icon: 'bolt' },
  { id: 'calm', label: 'Balanced', sub: 'Steady, no pressure', icon: 'sun' },
] as const;

/** Step 5 of 5 (optional): how the app talks to you. */
export default function Style() {
  const d = useDraft();
  return (
    <OnboardingStep step={5} title="How should ASCEND talk to you?" cta="Build my journey" onNext={() => router.push('/building' as never)}>
      <View style={{ gap: 10 }}>
        {STYLES.map((s) => <OptionRow key={s.id} label={s.label} sub={s.sub} icon={s.icon} selected={d.coach === s.id} onPress={() => d.set({ coach: s.id })} />)}
      </View>
    </OnboardingStep>
  );
}
