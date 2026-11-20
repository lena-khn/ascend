import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Input, Screen, TopBar, Txt } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

export default function LogIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const onboarded = useApp((s) => s.profile.onboarded);

  const logIn = async () => {
    setError(null);
    if (!supabase) { setError(onboarded ? null : 'Accounts connect once the backend is set up. Start with “Get started” for now.'); if (onboarded) router.replace('/'); return; }
    const { error: e } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (e) { setError(e.message); return; }
    router.replace(onboarded ? '/' : '/improve');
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
      {error && <Txt v="bodyS" color={colors.danger}>{error}</Txt>}
    </Screen>
  );
}
