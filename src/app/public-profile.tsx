import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { SignedIn } from '@/components/social';
import { Button, Card, Chip, Input, Row, Screen, Toggle, TopBar, Txt } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { colors } from '@/theme';

/** What other players can see, and who can message you. Saved on the server. */
export default function PublicProfile() {
  return (
    <Screen>
      <TopBar title="Public profile" />
      <SignedIn>{(me) => <Form me={me} />}</SignedIn>
    </Screen>
  );
}

function Form({ me }: { me: string }) {
  const [username, setUsername] = useState('');
  const [country, setCountry] = useState('');
  const [bio, setBio] = useState('');
  const [share, setShare] = useState(true);
  const [priv, setPriv] = useState(false);
  const [dm, setDm] = useState<'everyone' | 'friends' | 'nobody'>('friends');
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    supabase?.from('profiles').select('username, country, bio, share_stats, private_profile, dm_policy').eq('id', me).maybeSingle().then(({ data }) => {
      if (!data) return;
      setUsername(data.username ?? ''); setCountry(data.country ?? ''); setBio(data.bio ?? '');
      setShare(data.share_stats); setPriv(data.private_profile); setDm(data.dm_policy);
    });
  }, [me]);

  const save = async () => {
    if (!supabase) return;
    const u = username.trim().toLowerCase();
    if (u && !/^[a-z0-9_]{3,20}$/.test(u)) { setMsg('Username: 3–20 letters, numbers or _'); return; }
    const c = country.trim().toUpperCase();
    if (c && !/^[A-Z]{2}$/.test(c)) { setMsg('Country: two-letter code, e.g. PK, US, GB'); return; }
    const { error } = await supabase.from('profiles').update({ username: u || null, country: c || null, bio: bio.trim().slice(0, 160), share_stats: share, private_profile: priv, dm_policy: dm }).eq('id', me);
    setMsg(error ? (error.message.includes('duplicate') ? 'That username is taken.' : error.message) : 'Saved.');
  };

  return (
    <>
      <Input label="Username" value={username} onChangeText={setUsername} placeholder="sam_lifts" />
      <Input label="Country (for country rankings, optional)" value={country} onChangeText={setCountry} placeholder="PK" />
      <Input label="Bio" value={bio} onChangeText={setBio} multiline placeholder="What I’m working on this season" />
      <Card style={{ gap: 12 }}>
        <Row between><View style={{ flex: 1 }}><Txt v="bodyMStrong">Share my stats</Txt><Txt v="bodyS" color={colors.textTertiary}>Level, crest, skills and season XP on your card</Txt></View><Toggle label="Share stats" value={share} onChange={setShare} /></Row>
        <Row between><View style={{ flex: 1 }}><Txt v="bodyMStrong">Private profile</Txt><Txt v="bodyS" color={colors.textTertiary}>Hide me from rankings, search and feeds</Txt></View><Toggle label="Private profile" value={priv} onChange={setPriv} /></Row>
        <Txt v="bodyMStrong">Who can message me</Txt>
        <Row gap={8}>{(['everyone', 'friends', 'nobody'] as const).map((x) => <Chip key={x} label={x === 'everyone' ? 'Everyone (as requests)' : x === 'friends' ? 'Friends' : 'Nobody'} selected={dm === x} onPress={() => setDm(x)} />)}</Row>
      </Card>
      {msg && <Txt v="bodyS" color={msg === 'Saved.' ? colors.accentLight : colors.danger} center>{msg}</Txt>}
      <Button label="Save" onPress={save} />
      <Txt v="caption" color={colors.textTertiary} center>Tasks, journals, faith and reflections are never shown to anyone.</Txt>
    </>
  );
}
