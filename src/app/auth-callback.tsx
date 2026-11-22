import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Falcon } from '@/components/companion';
import { Button, Screen, Txt } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

/** Read the sign-in tokens Supabase puts in a confirmation link (#access_token=… or ?code=…). */
function tokensFrom(url: string) {
  const hash = url.includes('#') ? url.slice(url.indexOf('#') + 1) : '';
  const query = url.includes('?') ? url.slice(url.indexOf('?') + 1).split('#')[0] : '';
  const h = new URLSearchParams(hash);
  const q = new URLSearchParams(query);
  return { access: h.get('access_token'), refresh: h.get('refresh_token'), code: q.get('code'), error: h.get('error_description') ?? q.get('error_description') };
}

/** Opened from the "confirm your email" link. Signs you in and continues. */
export default function AuthCallback() {
  const url = Linking.useLinkingURL();
  const onboarded = useApp((s) => s.profile.onboarded);
  const [state, setState] = useState<'working' | 'done' | 'error'>('working');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!url || !supabase) return;
    const client = supabase;
    const t = tokensFrom(url);
    const go = async () => {
      if (t.error) { setState('error'); setMsg(t.error.replace(/\+/g, ' ')); return; }
      const r = t.code ? await client.auth.exchangeCodeForSession(t.code)
        : t.access && t.refresh ? await client.auth.setSession({ access_token: t.access, refresh_token: t.refresh }) : null;
      if (!r || r.error) { setState('error'); setMsg(r?.error?.message ?? 'This link is missing its sign-in details.'); return; }
      setState('done');
    };
    void go();
  }, [url]);

  return (
    <Screen footer={state === 'done' ? <Button label="Continue" onPress={() => router.replace(onboarded ? '/' : '/about')} /> : state === 'error' ? <Button label="Go to log in" onPress={() => router.replace('/log-in')} /> : undefined}>
      <View style={{ flex: 1, alignItems: 'center', gap: 14, paddingTop: 80 }}>
        <Falcon mood={state === 'done' ? 'proud' : state === 'error' ? 'calm' : 'happy'} size={110} />
        <Txt v="displayM" center>{state === 'done' ? 'Email confirmed!' : state === 'error' ? 'That link didn’t work' : 'Signing you in…'}</Txt>
        <Txt v="bodyM" color={colors.textSecondary} center>{state === 'done' ? 'You’re signed in. Let’s go.' : state === 'error' ? `${msg.endsWith('.') ? msg : `${msg}.`} Links expire after a while — log in to get a new one.` : 'One moment.'}</Txt>
      </View>
    </Screen>
  );
}
