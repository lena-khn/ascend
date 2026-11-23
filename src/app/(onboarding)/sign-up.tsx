import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Input, Row, Screen, TopBar, Txt } from '@/components/ui';
import { friendly } from '@/lib/auth';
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
    <Screen footer={<><Button label={busy ? 'Creating…' : 'Create account'} onPress={create} disabled={busy} /><Txt v="caption" color={colors.textTertiary} center>We’ll email you a link to confirm your account. By continuing you agree to the Terms and Privacy Policy.</Txt></>}>
      <TopBar />
      <View style={{ gap: 8 }}>
        <Txt v="displayM">Create your account</Txt>
        <Txt v="bodyM" color={colors.textSecondary}>Your progress is private unless you choose to share it.</Txt>
      </View>
      <Row gap={10}>
        <Button label="Apple" kind="secondary" style={{ flex: 1 }} onPress={() => setError('Apple sign-in arrives with the first store build.')} />
        <Button label="Google" kind="secondary" style={{ flex: 1 }} onPress={async () => {
          setError(null);
          if (!googleOn) { setError('Google sign-in isn’t switched on yet — use email for now.'); return; }
          try { if (await signInWithGoogle(null)) router.push('/about'); } catch (e) { setError((e as Error).message); }
        }} />
      </Row>
      <Input label="Name" value={name} onChangeText={(t) => set({ name: t })} placeholder="Your first name" />
      <Input label="Email" value={email} onChangeText={(t) => set({ email: t })} placeholder="you@example.com" />
      <Input label="Password" value={password} onChangeText={setPassword} placeholder="At least 8 characters" secure />
      {error && <Txt v="bodyS" color={colors.danger}>{error}</Txt>}
    </Screen>
  );
}
