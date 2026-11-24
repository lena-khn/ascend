import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Input, Screen, TopBar, Txt } from '@/components/ui';
import { friendly } from '@/lib/auth';
import { openLegal } from '@/lib/legal';
import { callbackUrl, signInWithGoogle, useGoogleEnabled } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { useDraft } from '@/store/onboarding';
import { colors } from '@/theme';

export default function SignUp() {
  const { name, email, set } = useDraft();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const googleOn = useGoogleEnabled();

  const create = async () => {
    setError(null);
    if (!name.trim() || !email.includes('@') || password.length < 8) { setError('Add your name, a valid email and a password of at least 8 characters.'); return; }
    if (supabase) {
      setBusy(true);
      const { data, error: e } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { name: name.trim() }, emailRedirectTo: callbackUrl(null) } });
      setBusy(false);
      if (e) { setError(friendly(e.message)); return; }
      // Email confirmation is on: no session until the link in the email is opened.
      if (!data.session) { setSent(true); return; }
    }
    router.push('/about');
  };

  if (sent) {
    return (
      <Screen footer={<><Button label="Resend email" kind="secondary" onPress={async () => { const r = await supabase?.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: callbackUrl(null) } }); setError(r?.error ? friendly(r.error.message) : 'Sent again. Check your inbox and spam folder.'); }} /><Button label="I’ve confirmed — log in" onPress={() => router.replace('/log-in')} /></>}>
        <TopBar />
        <Txt v="displayM">Check your email</Txt>
        <Txt v="bodyM" color={colors.textSecondary}>We sent a confirmation link to {email.trim()}. Open it on this device to finish signing in. It can take a minute — check spam too.</Txt>
        {error && <Txt v="bodyS" color={colors.textSecondary}>{error}</Txt>}
      </Screen>
    );
  }

  return (
    <Screen footer={<><Button label={busy ? 'Creating…' : 'Create account'} onPress={create} disabled={busy} /><Txt v="caption" color={colors.textTertiary} center>By continuing you agree to the <Txt v="caption" color={colors.accentLight} accessibilityRole="link" onPress={() => openLegal('terms')}>Terms</Txt> and <Txt v="caption" color={colors.accentLight} accessibilityRole="link" onPress={() => openLegal('privacy')}>Privacy Policy</Txt>.</Txt></>}>
      <TopBar />
      <View style={{ gap: 8 }}>
        <Txt v="displayM">Create your account</Txt>
        <Txt v="bodyM" color={colors.textSecondary}>Your progress is private unless you choose to share it.</Txt>
      </View>
      {/* Only sign-in methods that are switched on for this project are shown. */}
      {googleOn && (
        <>
          <Button label="Continue with Google" kind="secondary" onPress={async () => {
            setError(null);
            try { if (await signInWithGoogle(null)) router.push('/about'); } catch (e) { setError((e as Error).message); }
          }} />
          <Txt v="caption" color={colors.textTertiary} center>or with email</Txt>
        </>
      )}
      <Input label="Name" value={name} onChangeText={(t) => set({ name: t })} placeholder="Your first name" />
      <Input label="Email" value={email} onChangeText={(t) => set({ email: t })} placeholder="you@example.com" email />
      <Input label="Password" value={password} onChangeText={setPassword} placeholder="At least 8 characters" secure />
      {error && <Txt v="bodyS" color={colors.danger}>{error}</Txt>}
    </Screen>
  );
}
