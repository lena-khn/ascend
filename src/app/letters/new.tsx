import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Button, Card, Chip, Row, Screen, success, TopBar, Txt } from '@/components/ui';
import { addDays, dateKey, prettyDate } from '@/lib/dates';
import { pickMedia, removeMedia } from '@/lib/media';
import { useApp } from '@/store/app';
import { colors, radius, type } from '@/theme';

const WHEN = [30, 90, 180, 365];

/** Write a letter to your future self. It stays sealed until the date you choose. */
export default function NewLetter() {
  const s = useApp();
  const first = s.letters.length === 0;
  const [text, setText] = useState('');
  const [days, setDays] = useState(s.promises.at(-1)?.days ?? 90);
  const [photos, setPhotos] = useState<string[]>([]);
  const minor = s.assessment?.age === '13–17';
  const openOn = addDays(dateKey(), days);

  const add = async () => {
    const m = await pickMedia('library', ['images']);
    if (m) setPhotos([...photos, m.uri].slice(0, 3));
  };
  const leave = () => { photos.forEach((u) => removeMedia(u)); if (router.canGoBack()) router.back(); else router.replace('/transformation' as never); };
  const seal = () => {
    success();
    s.writeLetter({ text: text.trim(), photos, openOn });
    router.replace('/transformation' as never);
  };

  return (
    <Screen footer={<Button label={`Seal until ${prettyDate(openOn)}`} icon="lock" disabled={text.trim().length < 10} onPress={seal} />}>
      <TopBar title="Letter to future me" right={<Pressable onPress={leave} hitSlop={8}><Txt v="bodyS" color={colors.textSecondary}>Cancel</Txt></Pressable>} />
      <Txt v="bodyM" color={colors.textSecondary}>{first ? 'Day one. Tell the future you what today feels like, what you’re afraid of, and what you hope they’ll have done.' : 'What do you want the future you to remember about right now?'}</Txt>
      <TextInput maxFontSizeMultiplier={1.3} value={text} onChangeText={setText} multiline autoFocus placeholder={`Dear me in ${days} days,`} placeholderTextColor={colors.textTertiary}
        style={[type.bodyL, { color: colors.textPrimary, minHeight: 260, padding: 18, lineHeight: 26, borderRadius: radius.xl, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', textAlignVertical: 'top' }]} />

      <Txt v="bodyS" color={colors.textSecondary}>Open it in</Txt>
      <Row gap={8}>{WHEN.map((d) => <Chip key={d} label={`${d} days`} selected={days === d} onPress={() => setDays(d)} />)}</Row>

      {!minor && (
        <>
          <Txt v="bodyS" color={colors.textSecondary}>Attach starting photos <Txt v="bodyS" color={colors.textTertiary}>(optional, up to 3)</Txt></Txt>
          <Row gap={8}>
            {photos.map((u) => (
              <View key={u}>
                <Image source={{ uri: u }} style={{ width: 70, height: 92, borderRadius: 10 }} />
                <Pressable accessibilityLabel="Remove photo" onPress={() => { removeMedia(u); setPhotos(photos.filter((x) => x !== u)); }} style={{ position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.bgRaised, alignItems: 'center', justifyContent: 'center' }}><Icon name="x" size={12} /></Pressable>
              </View>
            ))}
            {photos.length < 3 && (
              <Pressable onPress={add} style={{ width: 70, height: 92, borderRadius: 10, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="plus" size={20} color={colors.textTertiary} />
              </Pressable>
            )}
          </Row>
        </>
      )}
      <Card><Row gap={8}><Icon name="lock" size={14} color={colors.textSecondary} /><Txt v="caption" color={colors.textSecondary} style={{ flex: 1 }}>Sealed and private. You can’t read it until {prettyDate(openOn)} — that’s the point.</Txt></Row></Card>
    </Screen>
  );
}
