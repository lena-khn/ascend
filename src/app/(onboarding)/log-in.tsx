import * as Linking from 'expo-linking';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { Button, Input, Screen, TopBar, Txt } from '@/components/ui';
import { friendly } from '@/lib/auth';
import { afterSignIn, callbackUrl, signInWithGoogle, useAuth, useGoogleEnabled } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { restoreOnce } from '@/lib/sync';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

/** The app's one log-in screen. `next` = the page to return to afterwards. */
export default function LogIn() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const auth = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState<'email' | 'google' | null>(null);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const onboarded = useApp((s) => s.profile.onboarded);
  const googleOn = useGoogleEnabled();

  // Already signed in (e.g. sent here by an old link): go straight on.
  if (auth.status === 'signedIn' && !busy) return <Redirect href={(next && next.startsWith('/') ? next : '/') as never} />;

  const finish = async (uid: string) => {
    await restoreOnce(uid); // bring back this account's progress on a new device before choosing where to go
    afterSignIn(next, useApp.getState().profile.onboarded);
  };

  const logIn = async () => {
    setError(null);
    if (!supabase) { setError(onboarded ? null : 'Accounts connect once the backend is set up. Start with “Get started” for now.'); if (onboarded) afterSignIn(next, onboarded); return; }
    if (!email.trim().includes('@') || !password) { setError('Enter your email and password.'); return; }
    setBusy('email');
    const { data, error: e } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (e || !data.user) { setBusy(null); setError(friendly(e?.message ?? 'Couldn’t sign in.')); setUnconfirmed(/not confirmed/i.test(e?.message ?? '')); return; }
    await finish(data.user.id);
  };

  const google = async () => {
    setError(null); setBusy('google');
    try {
      const ok = await signInWithGoogle(next);
      const { data } = (await supabase?.auth.getUser()) ?? { data: { user: null } };
      if (ok && data.user) await finish(data.user.id); else setBusy(null); // web navigates away; native may be cancelled
    } catch (e) { setError((e as Error).message); setBusy(null); }
  };

  // Account recovery: Supabase emails a link that opens /reset-password in the app.
  const forgot = async () => {
    setError(null); setInfo(null);
    if (!supabase) { setError('Account recovery needs the backend, which isn’t connected in this build.'); return; }
    if (!email.trim().includes('@')) { setError('Type your email above first.'); return; }
    const { error: e } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: Linking.createURL('/reset-password') });
    if (e) { setError(friendly(e.message)); return; }
    setInfo('If that email has an account, a reset link is on its way. Open it on this device.');
  };

  if (auth.status === 'loading') return <Screen><ActivityIndicator color={colors.textTertiary} style={{ marginTop: 80 }} /></Screen>;

  return (
    <Screen footer={<Button label={busy === 'email' ? 'Logging in…' : 'Log in'} disabled={!!busy} onPress={logIn} />}>
      <TopBar />
      <View style={{ gap: 8 }}>
        <Txt v="displayM">Welcome back</Txt>
        <Txt v="bodyM" color={colors.textSecondary}>{next ? 'Log in to continue — you’ll go straight back to where you were.' : 'Pick up where you left off.'}</Txt>
      </View>
      {googleOn && (
        <>
          <Button label={busy === 'google' ? 'Opening Google…' : 'Continue with Google'} kind="secondary" disabled={!!busy} onPress={google} />
          <Txt v="caption" color={colors.textTertiary} center>or with email</Txt>
        </>
      )}
      <Input label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" email />
      <Input label="Password" value={password} onChangeText={setPassword} secure placeholder="Your password" />
      <Txt v="bodyMStrong" color={colors.accentLight} onPress={forgot} accessibilityRole="button">Forgot password?</Txt>
      {error && <Txt v="bodyS" color={colors.danger}>{error}</Txt>}
      {info && <Txt v="bodyS" color={colors.textSecondary}>{info}</Txt>}
      {unconfirmed && <Txt v="bodyMStrong" color={colors.accentLight} accessibilityRole="button" onPress={async () => { const r = await supabase?.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: callbackUrl(next) } }); setInfo(r?.error ? friendly(r.error.message) : 'Confirmation email sent again. Check spam too.'); }}>Resend confirmation email</Txt>}
    </Screen>
  );
}
