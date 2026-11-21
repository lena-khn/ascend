import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Button, Input, Screen, TopBar, Txt } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { colors } from '@/theme';

/** Read the recovery tokens Supabase puts in the link (#access_token=… or ?code=…). */
function tokensFrom(url: string) {
  const hash = url.includes('#') ? url.slice(url.indexOf('#') + 1) : '';
  const query = url.includes('?') ? url.slice(url.indexOf('?') + 1).split('#')[0] : '';
  const h = new URLSearchParams(hash);
  const q = new URLSearchParams(query);
  return { access: h.get('access_token'), refresh: h.get('refresh_token'), code: q.get('code'), error: h.get('error_description') ?? q.get('error_description') };
}

/** Opened from the "reset your password" email. Sets a new password; progress is never touched. */
export default function ResetPassword() {
  const url = Linking.useLinkingURL();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!url || !supabase) return;
    const t = tokensFrom(url);
    const go = async () => {
      if (t.error) { setError(t.error); return; }
      const r = t.code
        ? await supabase!.auth.exchangeCodeForSession(t.code)
        : t.access && t.refresh ? await supabase!.auth.setSession({ access_token: t.access, refresh_token: t.refresh }) : null;
      if (!r) { setError('This link is missing its sign-in details. Request a new one from Log in.'); return; }
      if (r.error) { setError(r.error.message); return; }
      setReady(true);
    };
    void go();
  }, [url]);

  const save = async () => {
    setError(null);
    if (password.length < 8) { setError('Use at least 8 characters.'); return; }
    const { error: e } = await supabase!.auth.updateUser({ password });
    if (e) { setError(e.message); return; }
    setDone(true);
  };

  return (
    <Screen footer={done ? <Button label="Continue" onPress={() => router.replace('/')} /> : <Button label="Save new password" disabled={!ready} onPress={save} />}>
      <TopBar />
      <View style={{ gap: 8 }}>
        <Txt v="displayM">{done ? 'Password updated' : 'Set a new password'}</Txt>
        <Txt v="bodyM" color={colors.textSecondary}>{done ? 'You’re signed in. Your progress is exactly where you left it.' : ready ? 'Choose a password you haven’t used here before.' : 'Checking your reset link…'}</Txt>
      </View>
      {!done && ready && <Input label="New password" value={password} onChangeText={setPassword} secure placeholder="At least 8 characters" />}
      {error && <Txt v="bodyS" color={colors.danger}>{error}</Txt>}
    </Screen>
  );
}
