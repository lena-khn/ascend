import { router } from 'expo-router';
import { View } from 'react-native';

import { GlowNumber, GrowBar } from '@/components/insight';
import { OnboardingStep } from '@/components/onboarding';
import { Txt } from '@/components/ui';
import { nextStep, useDraft } from '@/store/onboarding';
import { colors } from '@/theme';

const AGE_MID: Record<string, number> = { '13–17': 15, '18–22': 20, '23–29': 26, '30–39': 35, '40+': 45 };

/**
 * Honest version of the "hours you'll waste" insight: computed only from the user's own answer.
 * No invented statistics about other users.
 */
export default function InsightTime() {
  const d = useDraft();
  const yearsLeft = Math.max(10, 80 - (AGE_MID[d.age] ?? 25));
  const perYear = d.phoneHours * 365;
  const lifetime = Math.round((perYear * yearsLeft) / 1000) * 1000;
  const back = Math.round(perYear / 2);
  return (
    <OnboardingStep step={9} title="" cta="Continue" onNext={() => router.push(nextStep('insight-time', d.goals) as never)}>
      <View style={{ alignItems: 'center', gap: 6, marginTop: 8 }}>
        <Txt v="headingL" center>At {d.phoneHours} hours a day, your phone takes</Txt>
        <GlowNumber>{lifetime.toLocaleString('en-US')}</GlowNumber>
        <Txt v="headingL" center>hours of your life</Txt>
        <Txt v="bodyS" color={colors.textTertiary} center>{d.phoneHours} h × 365 days × {yearsLeft} years</Txt>
      </View>
      <View style={{ flexDirection: 'row', marginTop: 12 }}>
        <GrowBar pct={1} label="TODAY’S PACE" valueLabel={`${perYear.toLocaleString('en-US')} h/yr`} />
        <GrowBar pct={0.5} highlight label="HALF THE SCROLLING" valueLabel={`+${back.toLocaleString('en-US')} h`} delay={300} />
      </View>
      <Txt v="bodyL" center>Cut it in half and you get back <Txt v="bodyL" color={colors.accentLight}>{back.toLocaleString('en-US')} hours a year</Txt> — enough to train, read and build something real.</Txt>
    </OnboardingStep>
  );
}
