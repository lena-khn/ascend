import { Redirect } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CharacterView } from '@/characters/CharacterView';
import { CLIP_NAMES, type ClipName } from '@/characters/clips';
import { playCharacter } from '@/characters/controller';
import type { Framing } from '@/characters/rig';
import { Txt } from '@/components/ui';

/**
 * Development only: review the character rig and every clip. Not reachable in production builds
 * (unless built with EXPO_PUBLIC_CHARACTER_LAB=1 for device testing). Open /character-lab in a dev build or on web.
 */
export default function CharacterLab() {
  const insets = useSafeAreaInsets();
  const [framing, setFraming] = useState<Framing>('thigh');
  const [fx, setFx] = useState(true);
  const [last, setLast] = useState<string>('character_idle');
  // Dev builds, or a test build made with EXPO_PUBLIC_CHARACTER_LAB=1 (device motion testing). Never in store builds.
  if (!__DEV__ && process.env.EXPO_PUBLIC_CHARACTER_LAB !== '1') return <Redirect href="/" />;
  const play = (c: ClipName) => { setLast(c); playCharacter(c, { channel: 'lab' }); };
  return (
    <ScrollView style={{ flex: 1, backgroundColor: '#000' }} contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24, paddingHorizontal: 16, gap: 12 }}>
      <Txt v="hudS" color="#8FB0E8">CHARACTER LAB · KAEL</Txt>
      <View style={{ alignItems: 'center', backgroundColor: '#07080B', borderRadius: 20, paddingVertical: 12 }}>
        <CharacterView character="kael" height={framing === 'full' ? 520 : 440} framing={framing} channel="lab" effects={fx} accessibilityLabel="Kael" />
      </View>
      <Txt v="bodyS" color="#A7ADB8">Last: {last}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(['character_idle', ...CLIP_NAMES] as ClipName[]).map((c) => (
          <Chip key={c} label={c.replace('character_', '')} onPress={() => play(c)} testID={`clip-${c}`} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(['bust', 'thigh', 'full'] as Framing[]).map((f) => <Chip key={f} label={`framing: ${f}`} active={framing === f} onPress={() => setFraming(f)} />)}
        <Chip label={`effects: ${fx ? 'on' : 'off'}`} active={fx} onPress={() => setFx(!fx)} />
      </View>
    </ScrollView>
  );
}

function Chip({ label, onPress, active, testID }: { label: string; onPress: () => void; active?: boolean; testID?: string }) {
  return (
    <Pressable testID={testID} accessibilityRole="button" onPress={onPress}
      style={{ paddingHorizontal: 12, height: 34, borderRadius: 17, justifyContent: 'center', backgroundColor: active ? '#FFFFFF' : 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' }}>
      <Txt v="bodyS" color={active ? '#000' : '#F5F5F5'}>{label}</Txt>
    </Pressable>
  );
}
