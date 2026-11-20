import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Button, Card, Chip, Input, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { prettyDate } from '@/lib/dates';
import { useApp } from '@/store/app';
import { colors, radius } from '@/theme';

// Appearance done the healthy way: routines, not ratings. No attractiveness scores, and no
// claims that face exercises reshape bone structure. Photos stay on this device.

const SEVEN_DAY = [
  { title: 'Morning skincare', detail: 'Cleanse, moisturise, sunscreen', icon: 'smile' as const, time: '07:15' },
  { title: 'Night skincare', detail: 'Cleanse, moisturise', icon: 'moon' as const, time: '22:00' },
  { title: 'Drink 2 L of water', detail: 'Spread through the day', icon: 'droplet' as const, time: '12:00' },
  { title: 'Posture check', detail: 'Shoulders back, chin level, 3× a day', icon: 'user' as const, time: '15:00' },
  { title: 'Brush & floss', detail: 'Twice a day; floss at night', icon: 'check' as const, time: '21:45' },
];

const STYLE_TIPS: Record<string, string[]> = {
  Hair: ['Ask a barber what suits your face shape and hair type; bring 2–3 reference photos you like.', 'Wash 2–4 times a week; use conditioner; get a trim every 4–8 weeks.'],
  Beard: ['Keep a clean neckline about two fingers above the Adam’s apple.', 'Trim weekly; a little beard oil helps dry skin underneath.'],
  Skin: ['Sunscreen daily is the most evidence-backed skin habit.', 'Change one product at a time so you know what works. See a dermatologist for persistent acne.'],
  Style: ['Fit matters more than brand: shoulders and length first.', 'Build a small wardrobe of neutral colours that all match.'],
};

export default function GlowUp() {
  const s = useApp();
  const minor = s.assessment?.age === '13–17';
  const [tab, setTab] = useState<keyof typeof STYLE_TIPS>('Skin');
  const [note, setNote] = useState('');
  const added = s.habits.some((h) => h.title === SEVEN_DAY[0].title);

  const addPlan = () => {
    for (const x of SEVEN_DAY) if (!s.habits.some((h) => h.title === x.title)) s.addHabit({ title: x.title, detail: x.detail, icon: x.icon, time: x.time, pillar: 'social', difficulty: 'easy', days: [0, 1, 2, 3, 4, 5, 6], kind: 'build', minutes: 5 });
  };
  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (!r.canceled && r.assets[0]) { s.addPhoto(r.assets[0].uri, note.trim()); setNote(''); }
  };

  return (
    <Screen>
      <TopBar title="Glow-up" />
      <Txt v="displayM">Look after yourself. Feel the difference.</Txt>
      <Txt v="bodyM" color={colors.textSecondary}>Routines for skin, hair, posture, sleep and style. No ratings, no unrealistic standards.</Txt>

      <SectionHeader title="Your 7-day glow-up plan" />
      <Card style={{ gap: 8 }}>
        {SEVEN_DAY.map((x) => <Row key={x.title} gap={10}><Icon name={x.icon} size={16} color={colors.accentLight} /><Txt v="bodyM" style={{ flex: 1 }}>{x.title}</Txt><Txt v="bodyS" color={colors.textTertiary}>{x.time}</Txt></Row>)}
        <Row gap={10}><Icon name="moon" size={16} color={colors.accentLight} /><Txt v="bodyM" style={{ flex: 1 }}>Same bedtime every night</Txt></Row>
        <Row gap={10}><Icon name="dumbbell" size={16} color={colors.accentLight} /><Txt v="bodyM" style={{ flex: 1 }}>Three workouts this week</Txt></Row>
        <Button label={added ? 'Added to your missions ✓' : 'Add to my daily missions'} disabled={added} onPress={addPlan} />
      </Card>

      <SectionHeader title="Guides" />
      <Row gap={8}>{(Object.keys(STYLE_TIPS) as (keyof typeof STYLE_TIPS)[]).map((k) => <Chip key={k} label={k} selected={tab === k} onPress={() => setTab(k)} />)}</Row>
      <Card style={{ gap: 8 }}>{STYLE_TIPS[tab].map((t) => <Txt key={t} v="bodyM" color={colors.textSecondary}>• {t}</Txt>)}</Card>
      <Card style={{ gap: 6 }}>
        <Txt v="headingS">About face massage and “jawline exercises”</Txt>
        <Txt v="bodyS" color={colors.textSecondary}>A gentle face massage can feel relaxing and is a nice part of a skincare routine. It won’t change your bone structure — be wary of anyone who claims it will.</Txt>
      </Card>

      <SectionHeader title="Progress photos" />
      <Card style={{ gap: 10 }}>
        <Row gap={8}><Icon name="lock" size={14} color={colors.textSecondary} /><Txt v="hudS" color={colors.textSecondary}>PRIVATE · STORED ON THIS DEVICE ONLY</Txt></Row>
        {minor ? (
          <Txt v="bodyS" color={colors.textSecondary}>Progress photos are turned off for under-18 accounts. Track your routines instead.</Txt>
        ) : (
          <>
            <Input label="Note (optional)" value={note} onChangeText={setNote} placeholder="Week 1, morning light" />
            <Button label="Add a photo" kind="secondary" icon="image" onPress={pick} />
            {s.photos.length >= 2 && <Txt v="bodyS" color={colors.textSecondary}>Before and after: first photo {prettyDate(s.photos.at(-1)!.date)}, latest {prettyDate(s.photos[0].date)}.</Txt>}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {s.photos.map((p) => (
                <Pressable key={p.id} onLongPress={() => s.removePhoto(p.id)} accessibilityLabel={`Photo from ${p.date}, hold to delete`}>
                  <Image source={{ uri: p.uri }} style={{ width: 100, height: 130, borderRadius: radius.md }} contentFit="cover" />
                  <Txt v="caption" color={colors.textTertiary}>{p.date}</Txt>
                </Pressable>
              ))}
            </View>
          </>
        )}
      </Card>
      <Card style={{ gap: 6 }}>
        <Txt v="headingS">AI style suggestions</Txt>
        <Txt v="bodyS" color={colors.textSecondary}>Optional photo-based suggestions for hairstyles, grooming and skincare are coming with Premium. They’ll give ideas you can choose from — never a score of how you look.</Txt>
        <Button label="See Premium" kind="ghost" onPress={() => router.push('/premium')} />
      </Card>
    </Screen>
  );
}
