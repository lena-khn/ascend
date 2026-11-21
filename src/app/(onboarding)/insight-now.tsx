import { router } from 'expo-router';
import { View } from 'react-native';
import Animated, { FadeIn, FadeInUp } from 'react-native-reanimated';

import { OnboardingStep } from '@/components/onboarding';
import { ProgressBar } from '@/components/rpg';
import { Emblem, Orb, Row, Txt } from '@/components/ui';
import { statsOf } from '@/store/app';
import { nextStep, useDraft } from '@/store/onboarding';
import { colors, radius, tint } from '@/theme';
import { duration } from '@/theme/motion';

/** "Where you are now": a starting character built from the answers so far. */
export default function InsightNow() {
  const d = useDraft();
  const stats = statsOf({ xp: [], assessment: d });
  return (
    <OnboardingStep step={10} title="" cta="Continue" onNext={() => router.push(nextStep('insight-now', d.goals) as never)}>
      <Txt v="headingL" center>Where you are <Txt v="headingL" style={{ textShadowColor: colors.textPrimary, textShadowRadius: 10 }}>now</Txt></Txt>
      <Animated.View entering={FadeIn.duration(duration.celebrate * 1.5)} style={{ height: 300, marginHorizontal: -20 }}>
        <Orb size={320} color={colors.accent} opacity={0.35} style={{ left: '50%', marginLeft: -160, top: -10 }} />
        <View style={{ alignItems: 'center', paddingTop: 50 }}><Emblem size={130} /></View>
        <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, alignItems: 'center' }}>
          <Txt v="headingM" color={colors.textSecondary}>The Beginning</Txt>
          <Txt v="displayL" style={{ fontSize: 40, lineHeight: 46, textShadowColor: colors.textPrimary, textShadowRadius: 12 }}>Level 1</Txt>
          <Txt v="hudM" color={colors.textTertiary}>BEGINNER</Txt>
        </View>
      </Animated.View>
      <ProgressBar progress={0.02} height={14} color="#3A3A3E" />
      <Row between><Txt v="hudS" color={colors.textTertiary}>LV. 1</Txt><Txt v="hudS" color={colors.textTertiary}>LV. 50</Txt></Row>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>
        {stats.map((st, i) => (
          <Animated.View key={st.id} entering={FadeInUp.delay(200 + i * 90).duration(duration.slow)}
            style={{ width: '31.5%', paddingVertical: 14, borderRadius: radius.lg, alignItems: 'center', gap: 4, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: tint(st.color, 0.25), shadowColor: st.color, shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 0 } }}>
            <View style={{ width: 14, height: 14, borderWidth: 2, borderColor: st.color, borderRadius: 3, transform: [{ rotate: '45deg' }] }} />
            <Txt v="hudL" style={{ fontFamily: 'PlusJakartaSans_700Bold' }}>{st.value}</Txt>
            <Txt v="bodyS" color={st.color}>{st.name}</Txt>
          </Animated.View>
        ))}
      </View>
      <Txt v="caption" color={colors.textTertiary} center>Estimated from your answers. Every stat grows with real actions in that area.</Txt>
    </OnboardingStep>
  );
}
