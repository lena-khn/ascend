import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { Icon } from '@/components/icon';
import { Button, Card, Empty, Row, Screen, success, TopBar, Txt } from '@/components/ui';
import { dateKey, daysBetween, prettyDate } from '@/lib/dates';
import { streak, totalXp, useApp } from '@/store/app';
import { colors, radius } from '@/theme';

function confirm(run: () => void) {
  const t = 'Delete this letter?';
  const b = 'It and any attached photos are removed from this device.';
  if (Platform.OS === 'web') { if (window.confirm(`${t}\n\n${b}`)) run(); return; }
  Alert.alert(t, b, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: run }]);
}

/** A letter from your past self: sealed until its day, then opened beside the progress since. */
export default function LetterView() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useApp();
  const l = s.letters.find((x) => x.id === id);
  const [opening, setOpening] = useState(false);
  if (!l) return <Screen><TopBar /><Empty icon="pen" title="Letter not found" body="It may have been deleted." /></Screen>;
  const today = dateKey();
  const ready = l.openOn <= today;
  const del = () => confirm(() => { s.removeLetter(l.id); if (router.canGoBack()) router.back(); else router.replace('/transformation' as never); });

  if (!ready) {
    return (
      <Screen footer={<Button label="Delete letter" kind="ghost" icon="trash" onPress={del} />}>
        <TopBar title="Sealed letter" />
        <View style={{ alignItems: 'center', gap: 12, paddingTop: 50 }}>
          <View style={{ width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft, borderWidth: 1, borderColor: colors.glassBorder }}><Icon name="lock" size={40} color={colors.accentLight} /></View>
          <Txt v="displayM" center>Opens in {daysBetween(today, l.openOn)} days</Txt>
          <Txt v="bodyM" color={colors.textSecondary} center>You wrote this on {prettyDate(l.writtenOn)}. Keep going — it’ll be worth the wait.</Txt>
        </View>
      </Screen>
    );
  }

  if (!l.openedAt && !opening) {
    return (
      <Screen footer={<Button label="Open my letter" icon="sparkles" onPress={() => { success(); setOpening(true); s.openLetter(l.id); }} />}>
        <TopBar />
        <Animated.View entering={FadeIn.duration(700)} style={{ alignItems: 'center', gap: 14, paddingTop: 60 }}>
          <Txt v="hudS" color={colors.accentLight} style={{ letterSpacing: 4 }}>A LETTER FROM YOU</Txt>
          <Txt v="displayL" center>{daysBetween(l.writtenOn, today)} days ago, you wrote to the person you are now.</Txt>
          <Txt v="bodyL" color={colors.textSecondary} center>Take a breath. Then open it.</Txt>
        </Animated.View>
      </Screen>
    );
  }

  const then = l.snapshot;
  const now = { streak: streak(s), best: s.bestStreak, checkIns: Object.values(s.completions).reduce((a, x) => a + x.length, 0), books: s.reading.filter((r) => r.status === 'done').length, xp: totalXp(s) };
  const latestPhoto = [...s.proofs].filter((p) => p.kind === 'photo' && p.uri && p.angle).sort((a, b) => b.date.localeCompare(a.date))[0];
  const rows: [string, number, number][] = [['Habit check-ins', then.checkIns, now.checkIns], ['Best streak', then.best, now.best], ['Books finished', then.books, now.books], ['XP', then.xp, now.xp]];

  return (
    <Screen footer={<Button label="Delete letter" kind="ghost" icon="trash" onPress={del} />}>
      <TopBar title={`Written ${prettyDate(l.writtenOn)}`} />
      <Animated.View entering={FadeInDown.duration(600)} style={{ padding: 22, gap: 14, borderRadius: radius.xxl, backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' }}>
        <Txt v="bodyL" style={{ lineHeight: 26 }}>{l.text}</Txt>
        <Txt v="caption" color={colors.textTertiary}>— you, {prettyDate(l.writtenOn)}</Txt>
      </Animated.View>

      {(l.photos.length > 0 || latestPhoto) && (
        <Row gap={8} style={{ alignItems: 'flex-start' }}>
          {l.photos[0] && <View style={{ flex: 1, gap: 6 }}><Image source={{ uri: l.photos[0] }} style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: radius.lg }} /><Txt v="caption" color={colors.textSecondary} center>Then</Txt></View>}
          {latestPhoto && <View style={{ flex: 1, gap: 6 }}><Image source={{ uri: latestPhoto.uri }} style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: radius.lg }} /><Txt v="caption" color={colors.textSecondary} center>Now · {prettyDate(latestPhoto.date)}</Txt></View>}
        </Row>
      )}

      <Card>
        <Txt v="headingS">Since you wrote this</Txt>
        {rows.map(([label, a, b]) => (
          <Row key={label} between>
            <Txt v="bodyM" color={colors.textSecondary}>{label}</Txt>
            <Txt v="bodyMStrong">{a.toLocaleString('en-US')} → {b.toLocaleString('en-US')}{b > a ? <Txt v="bodyS" color={colors.success}>  +{(b - a).toLocaleString('en-US')}</Txt> : null}</Txt>
          </Row>
        ))}
        <Txt v="bodyS" color={colors.textSecondary}>Current streak: {now.streak} days.</Txt>
      </Card>
      <Button label="Write my next letter" icon="pen" kind="secondary" onPress={() => router.push('/letters/new' as never)} />
    </Screen>
  );
}
