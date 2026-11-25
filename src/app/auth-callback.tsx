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
  const linked = Linking.useLinkingURL();
  const { next, code, error_description } = useLocalSearchParams<{ next?: string; code?: string; error_description?: string }>();
  const auth = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [exchanged, setExchanged] = useState(false);
  // The route's own parameters are the most reliable source; the raw link covers #token links.
  const url = code ? `?code=${encodeURIComponent(code)}`
    : error_description ? `?error_description=${encodeURIComponent(error_description)}`
    : linked;

  useEffect(() => {
    if (!url) return;
    completeFromUrl(url).then(() => setExchanged(true), (e: Error) => {
      // A link without details while already signed in (e.g. the Google sheet finished first) is fine.
      if (auth.status === 'signedIn') setExchanged(true); else setError(e.message);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  // Never leave anyone on "Signing you in…": if nothing has finished after 45 s (no sign-in details
  // in the link, or the server never answered), say so and offer the way back.
  useEffect(() => {
    const t = setTimeout(() => setError((e) => e ?? 'Signing in took too long. Check your connection and try again.'), 45_000);
    return () => clearTimeout(t);
  }, []);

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
