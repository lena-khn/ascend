import { router } from 'expo-router';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Button, Emblem, Orb, Screen, Txt } from '@/components/ui';
import { colors } from '@/theme';
import { duration, easing } from '@/theme/motion';

export default function Welcome() {
  return (
    <Screen
      scroll={false}
      orbs={<><Orb size={560} color={colors.accent} opacity={0.5} style={{ left: -140, top: 80 }} /><Orb size={420} color="#3F74FF" opacity={0.35} style={{ left: 150, top: 260 }} /></>}
      footer={<><Button label="Get started" onPress={() => router.push('/sign-up')} /><Button label="I already have an account" kind="ghost" onPress={() => router.push('/log-in')} /></>}>
      <View style={{ flex: 1, justifyContent: 'flex-end', gap: 16, paddingBottom: 12 }}>
        <Animated.View entering={FadeInDown.duration(duration.celebrate).easing(easing.enter)} style={{ gap: 16 }}>
          <Emblem size={56} />
          <Txt v="displayL">Become stronger than you were yesterday.</Txt>
          <Txt v="bodyL" color={colors.textSecondary}>Goals, habits and routines in one place. Earn XP for real effort, never for screen time.</Txt>
        </Animated.View>
      </View>
    </Screen>
  );
}
