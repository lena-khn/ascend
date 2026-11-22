import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { SignedIn } from '@/components/social';
import { Button, Input, Row, Screen, TopBar, Toggle, Txt } from '@/components/ui';
import { createGuild } from '@/lib/social';
import { colors, tint } from '@/theme';

const EMBLEMS: IconName[] = ['shield', 'swords', 'crown', 'flame', 'bolt', 'star', 'trophy', 'dumbbell', 'book', 'globe'];
const COLORS = ['#1F2024', '#4A4E58', '#4F8A74', '#6F67A3', '#B27A4E', '#B8892B', '#8E6BAA', '#A8687F'];

/** Found a guild: name, emblem, colour, description, open or invite-only. */
export default function NewGuild() {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [emblem, setEmblem] = useState<IconName>('shield');
  const [color, setColor] = useState(COLORS[0]);
  const [open, setOpen] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Screen>
      <TopBar title="Found a guild" />
      <SignedIn>{() => (
        <>
          <View style={{ alignItems: 'center' }}>
            <View style={{ width: 88, height: 88, borderRadius: 28, backgroundColor: tint(color, 0.2), borderWidth: 2, borderColor: color, alignItems: 'center', justifyContent: 'center' }}><Icon name={emblem} size={42} color={color} /></View>
          </View>
          <Input label="Guild name" value={name} onChangeText={setName} placeholder="The Early Risers" />
          <Input label="Description" value={desc} onChangeText={setDesc} multiline placeholder="What your guild is about and how you support each other" />
          <Txt v="bodyS" color={colors.textSecondary}>Emblem</Txt>
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            {EMBLEMS.map((e) => <Pressable key={e} onPress={() => setEmblem(e)} style={{ width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: emblem === e ? colors.accentSoft : colors.glassCard, borderWidth: 1, borderColor: emblem === e ? colors.accent : colors.glassBorder }}><Icon name={e} size={20} color={emblem === e ? colors.accentLight : colors.textSecondary} /></Pressable>)}
          </Row>
          <Txt v="bodyS" color={colors.textSecondary}>Colour</Txt>
          <Row gap={8}>{COLORS.map((c) => <Pressable key={c} accessibilityLabel={`Colour ${c}`} onPress={() => setColor(c)} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c, borderWidth: color === c ? 3 : 0, borderColor: colors.textPrimary }} />)}</Row>
          <Row between><View style={{ flex: 1 }}><Txt v="bodyMStrong">Open to anyone</Txt><Txt v="bodyS" color={colors.textTertiary}>Off = invite only</Txt></View><Toggle label="Open guild" value={open} onChange={setOpen} /></Row>
          {err && <Txt v="bodyS" color={colors.danger}>{err}</Txt>}
          <Button label="Found guild" disabled={name.trim().length < 3} onPress={async () => { try { const id = await createGuild(name, emblem, color, desc.trim(), open); router.replace(`/guild/${id}` as never); } catch (e) { setErr((e as Error).message); } }} />
          <Txt v="caption" color={colors.textTertiary} center>Up to 50 members. You can be in one guild at a time.</Txt>
        </>
      )}</SignedIn>
    </Screen>
  );
}
