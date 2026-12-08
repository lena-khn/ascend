import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Icon } from '@/components/icon';

import { Button, Input, Screen, TopBar, Txt } from '@/components/ui';
import { friendly } from '@/lib/auth';
import { openLegal } from '@/lib/legal';
import { callbackUrl, signInWithGoogle, useGoogleEnabled } from '@/lib/session';
import { usernameFree } from '@/lib/social';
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
  // Username: unique for everyone, checked while typing (the server has the final say at sign-up).
  const [username, setUsername] = useState('');
  const typed = username.trim().toLowerCase();
  const formatOk = /^[a-z0-9_]{3,20}$/.test(typed);
  const [check, setCheck] = useState<{ u: string; st: string } | null>(null);
  useEffect(() => {
    if (!formatOk) return;
    let alive = true;
    const t = setTimeout(() => { usernameFree(typed).then((st) => { if (alive) setCheck({ u: typed, st }); }, () => { if (alive) setCheck({ u: typed, st: 'offline' }); }); }, 400);
    return () => { alive = false; clearTimeout(t); };
  }, [typed, formatOk]);
  const st = !typed ? 'empty' : !formatOk ? 'invalid' : check?.u === typed ? check.st : 'checking';
  const userNote = st === 'empty' ? 'How friends find you. Letters, numbers and _ (3–20).' : st === 'invalid' ? '3–20 characters: lowercase letters, numbers or _'
    : st === 'taken' ? `@${typed} is taken. Try another.` : st === 'reserved' ? `@${typed} is reserved. Try another.`
      : st === 'available' ? `@${typed} is yours if you sign up now` : st === 'offline' ? 'Couldn’t check right now — it’s checked again when you sign up.' : 'Checking…';
  const userOk = st === 'available' || st === 'offline';

  const create = async () => {
    setError(null);
    if (!name.trim() || !email.includes('@') || password.length < 8) { setError('Add your name, a valid email and a password of at least 8 characters.'); return; }
    if (!userOk) { setError(st === 'checking' ? 'Checking your username… try again in a moment.' : st === 'empty' ? 'Choose a username.' : userNote); return; }
    if (supabase) {
      setBusy(true);
      const { data, error: e } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { name: name.trim(), username: typed }, emailRedirectTo: callbackUrl(null) } });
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
      <View style={{ gap: 6 }}>
        <Input label="Username" value={username} onChangeText={(t) => setUsername(t.replace(/\s/g, '').toLowerCase())} placeholder="sam_lifts" />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {st === 'available' && <Icon name="check" size={13} color={colors.success} />}
          <Txt v="caption" color={st === 'available' ? colors.success : st === 'taken' || st === 'reserved' || (st === 'invalid' && typed.length > 2) ? colors.danger : colors.textTertiary} style={{ flex: 1 }}>{userNote}</Txt>
        </View>
      </View>
      <Input label="Email" value={email} onChangeText={(t) => set({ email: t })} placeholder="you@example.com" email />
      <Input label="Password" value={password} onChangeText={setPassword} placeholder="At least 8 characters" secure />
      {error && <Txt v="bodyS" color={colors.danger}>{error}</Txt>}
    </Screen>
  );
}
