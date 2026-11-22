import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Input, Screen, TopBar, Txt } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { friendly } from '@/lib/auth';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

export default function LogIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const onboarded = useApp((s) => s.profile.onboarded);

  const logIn = async () => {
    setError(null);
    if (!supabase) { setError(onboarded ? null : 'Accounts connect once the backend is set up. Start with “Get started” for now.'); if (onboarded) router.replace('/'); return; }
    const { error: e } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (e) { setError(friendly(e.message)); setUnconfirmed(/not confirmed/i.test(e.message)); return; }
    router.replace(onboarded ? '/' : '/about');
  };

  // Account recovery: Supabase emails a link that opens /reset-password in the app.
  const forgot = async () => {
    setError(null); setInfo(null);
    if (!supabase) { setError('Account recovery needs the backend, which isn’t connected in this build.'); return; }
    if (!email.trim().includes('@')) { setError('Type your email above first.'); return; }
    const { error: e } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: Linking.createURL('/reset-password') });
    if (e) { setError(e.message); return; }
    setInfo('If that email has an account, a reset link is on its way. Open it on this phone.');
  };

  return (
    <Screen footer={<Button label="Log in" onPress={logIn} />}>
      <TopBar />
      <View style={{ gap: 8 }}>
        <Txt v="displayM">Welcome back</Txt>
        <Txt v="bodyM" color={colors.textSecondary}>Pick up where you left off.</Txt>
      </View>
      <Input label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" />
      <Input label="Password" value={password} onChangeText={setPassword} secure placeholder="Your password" />
      <Txt v="bodyMStrong" color={colors.accentLight} onPress={forgot} accessibilityRole="button">Forgot password?</Txt>
      {error && <Txt v="bodyS" color={colors.danger}>{error}</Txt>}
      {info && <Txt v="bodyS" color={colors.textSecondary}>{info}</Txt>}
      {unconfirmed && <Txt v="bodyMStrong" color={colors.accentLight} accessibilityRole="button" onPress={async () => { const r = await supabase?.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: Linking.createURL('/auth-callback') } }); setInfo(r?.error ? friendly(r.error.message) : 'Confirmation email sent again. Check spam too.'); }}>Resend confirmation email</Txt>}
    </Screen>
  );
}
