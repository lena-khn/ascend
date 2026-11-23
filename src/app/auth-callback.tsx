import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Falcon } from '@/components/companion';
import { Button, Screen, Txt } from '@/components/ui';
import { afterSignIn, completeFromUrl, useAuth } from '@/lib/session';
import { restoreOnce } from '@/lib/sync';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

/**
 * Where Supabase sends people back after Continue with Google or an email confirmation link.
 * Exchanges the one-time code for a session, restores progress, and continues to `next`.
 */
export default function AuthCallback() {
  const url = Linking.useLinkingURL();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const auth = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [exchanged, setExchanged] = useState(false);

  useEffect(() => {
    if (!url) return;
    completeFromUrl(url).then(() => setExchanged(true), (e: Error) => setError(e.message));
  }, [url]);

  // Once the shared session says we're signed in, continue automatically.
  useEffect(() => {
    if (!exchanged || auth.status !== 'signedIn' || !auth.userId) return;
    restoreOnce(auth.userId).finally(() => afterSignIn(next, useApp.getState().profile.onboarded));
  }, [exchanged, auth.status, auth.userId, next]);

  return (
    <Screen footer={error ? <Button label="Back to log in" onPress={() => router.replace({ pathname: '/log-in', params: next ? { next } : {} } as never)} /> : undefined}>
      <View style={{ flex: 1, alignItems: 'center', gap: 14, paddingTop: 80 }}>
        <Falcon mood={error ? 'calm' : 'happy'} size={110} />
        <Txt v="displayM" center>{error ? 'Sign-in didn’t finish' : 'Signing you in…'}</Txt>
        <Txt v="bodyM" color={colors.textSecondary} center>{error ?? 'One moment.'}</Txt>
      </View>
    </Screen>
  );
}
