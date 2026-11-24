import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Button, Emblem, Orb, Screen, Txt } from '@/components/ui';
import { afterSignIn, signInWithGoogle, useAuth, useGoogleEnabled } from '@/lib/session';
import { useApp } from '@/store/app';
import { colors } from '@/theme';
import { duration, easing } from '@/theme/motion';

export default function Welcome() {
  // Already signed in (one login for the whole app): never show the sign-up/log-in choice again.
  const auth = useAuth();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const googleOn = useGoogleEnabled();
  const onboarded = useApp((s) => s.profile.onboarded);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (auth.status === 'signedIn') return <Redirect href="/" />;
  // One tap: new Google accounts continue to the questions, returning ones go straight in.
  const google = async () => {
    setBusy(true); setError(null);
    try { if (await signInWithGoogle(next ?? null)) afterSignIn(next, onboarded); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  return (
    <Screen
      scroll={false}
      orbs={<><Orb size={560} color="#FFFFFF" opacity={0.07} style={{ left: -140, top: 80 }} /><Orb size={420} color="#FFFFFF" opacity={0.05} style={{ left: 150, top: 260 }} /></>}
      footer={<>{error && <Txt v="bodyS" color={colors.danger} center>{error}</Txt>}<Button label="Get started" onPress={() => router.push('/sign-up')} />{googleOn && <Button label={busy ? 'Opening Google…' : 'Continue with Google'} kind="secondary" disabled={busy} onPress={google} />}<Button label="I already have an account" kind="ghost" onPress={() => router.push({ pathname: '/log-in', params: next ? { next } : {} } as never)} /></>}>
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
