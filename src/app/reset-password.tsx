import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Button, Input, Screen, TopBar, Txt } from '@/components/ui';
import { completeFromUrl } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { colors } from '@/theme';

/** Opened from the "reset your password" email. Sets a new password; progress is never touched. */
export default function ResetPassword() {
  const url = Linking.useLinkingURL();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!url || !supabase) return;
    // Same one-time link handling as sign-in (exchanged once, PKCE or older #token links).
    completeFromUrl(url).then(() => setReady(true), (e: Error) => setError(e.message));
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
