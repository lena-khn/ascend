import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { Button, Input, Screen, TopBar, Txt } from '@/components/ui';
import { checkNewPassword, friendlyReset, MIN_PASSWORD } from '@/lib/auth';
import { afterSignIn, completeRecovery, useAuth } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { restoreOnce } from '@/lib/sync';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

type Phase = 'checking' | 'ready' | 'invalid' | 'done';
type Params = { code?: string; token_hash?: string; type?: string; error_description?: string };

/**
 * Opened from the "reset your password" email (redirect: ascend://reset-password or <web>/reset-password).
 * Turns the link into a short recovery session, lets the person choose a new password, and leaves them
 * signed in. Progress and data are never touched.
 */
export default function ResetPassword() {
  const linked = Linking.useLinkingURL();
  const { code, token_hash, type, error_description } = useLocalSearchParams<Params>();
  const auth = useAuth();
  const [phase, setPhase] = useState<Phase>(supabase ? 'checking' : 'invalid');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(supabase ? null : 'Account recovery needs the backend, which isn’t connected in this build.');
  const [busy, setBusy] = useState(false);

  // The route's own parameters are the most reliable source; the raw link covers #token links.
  const url = error_description ? `?error_description=${encodeURIComponent(error_description)}`
    : token_hash ? `?token_hash=${encodeURIComponent(token_hash)}&type=${encodeURIComponent(type ?? 'recovery')}`
    : code ? `?code=${encodeURIComponent(code)}`
    : linked;

  // Supabase announces a recovery session with PASSWORD_RECOVERY (code exchange or token_hash).
  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setPhase((p) => (p === 'done' ? p : 'ready'));
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Exchange the link once.
  useEffect(() => {
    if (!supabase) return;
    if (!url) {
      // No link at all (e.g. opened directly). Give a slow cold start a moment before giving up.
      const t = setTimeout(() => setPhase((p) => (p === 'checking' ? 'invalid' : p)), 4000);
      return () => clearTimeout(t);
    }
    let alive = true;
    completeRecovery(url).then(
      () => { if (alive) setPhase((p) => (p === 'done' ? p : 'ready')); },
      (e: Error) => { if (alive) { setPhase('invalid'); setError(friendlyReset(e.message)); } },
    );
    return () => { alive = false; };
  }, [url]);

  const save = async () => {
    setError(null);
    const problem = checkNewPassword(password, confirm);
    if (problem) { setError(problem); return; }
    setBusy(true);
    const { error: e } = await supabase!.auth.updateUser({ password });
    setBusy(false);
    if (e) { setError(friendlyReset(e.message)); return; }
    setPassword(''); setConfirm('');
    setPhase('done');
  };

  const goOn = async () => {
    if (!auth.userId) { router.replace('/log-in' as never); return; }
    setBusy(true);
    await restoreOnce(auth.userId).catch(() => {});
    afterSignIn(null, useApp.getState().profile.onboarded);
  };

  const footer =
    phase === 'done' ? <Button label={busy ? 'Opening…' : auth.userId ? 'Continue' : 'Go to log in'} disabled={busy} onPress={goOn} />
    : phase === 'invalid' ? <Button label="Request a new link" onPress={() => router.replace('/forgot-password' as never)} />
    : phase === 'ready' ? <Button label={busy ? 'Saving…' : 'Save new password'} disabled={busy} onPress={save} />
    : undefined;

  const title = phase === 'done' ? 'Password updated' : phase === 'invalid' ? 'Link not valid' : 'Set a new password';
  const body =
    phase === 'done' ? (auth.userId ? 'You’re signed in. Your progress is exactly where you left it.' : 'Log in with your new password.')
    : phase === 'invalid' ? (error ?? 'This page needs the link from your reset email. Request a new one and open it on this device.')
    : phase === 'ready' ? `Choose a new password with at least ${MIN_PASSWORD} characters.`
    : 'Checking your reset link…';

  return (
    <Screen footer={footer}>
      <TopBar />
      <View style={{ gap: 8 }}>
        <Txt v="displayM">{title}</Txt>
        <Txt v="bodyM" color={colors.textSecondary}>{body}</Txt>
      </View>
      {phase === 'checking' && <ActivityIndicator color={colors.textTertiary} style={{ marginTop: 24 }} />}
      {phase === 'ready' && (
        <>
          <Input label="New password" value={password} onChangeText={(t) => { setPassword(t); if (error) setError(null); }} secure placeholder={`At least ${MIN_PASSWORD} characters`} />
          <Input label="Confirm new password" value={confirm} onChangeText={(t) => { setConfirm(t); if (error) setError(null); }} secure placeholder="Type it again" />
        </>
      )}
      {phase !== 'invalid' && error && <Txt v="bodyS" color={colors.danger} accessibilityLiveRegion="polite">{error}</Txt>}
      {phase === 'invalid' && <Txt v="bodyMStrong" color={colors.accentLight} accessibilityRole="button" onPress={() => router.replace('/log-in' as never)}>Back to log in</Txt>}
    </Screen>
  );
}
