import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';

import { StatBox } from '@/components/transformation';
import { Card, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { ACHIEVEMENTS } from '@/data/content';
import { dateKey } from '@/lib/dates';
import { bestStreakOf, isArchived } from '@/lib/habits';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Monthly progress report, built entirely from what was recorded that month. */
export default function MonthReport() {
  const { m = dateKey().slice(0, 7) } = useLocalSearchParams<{ m?: string }>();
  const s = useApp();
  const inMonth = (d: string) => d.startsWith(m);
  const checkIns = Object.values(s.completions).reduce((a, l) => a + l.filter(inMonth).length, 0);
  const xp = s.xp.filter((e) => inMonth(e.date)).reduce((a, e) => a + e.amount, 0);
  const proofs = s.proofs.filter((p) => inMonth(p.date));
  const photos = proofs.filter((p) => p.kind === 'photo' && p.uri);
  const ach = ACHIEVEMENTS.filter((a) => s.achievements[a.id] && inMonth(dateKey(new Date(s.achievements[a.id]))));
  const evenings = Object.entries(s.daily).filter(([d, x]) => inMonth(d) && x.evening);
  const effort = evenings.length ? Math.round((evenings.reduce((a, [, x]) => a + x.evening!.effort, 0) / evenings.length) * 10) / 10 : null;
  const focus = Math.round(s.focus.filter((f) => inMonth(f.date)).reduce((a, f) => a + f.minutes, 0) / 60);
  const ms = s.measurements.filter((x) => inMonth(x.date)).sort((a, b) => a.date.localeCompare(b.date));
  const habits = s.habits.filter((h) => !isArchived(h)).map((h) => ({ h, n: (s.completions[h.id] ?? []).filter(inMonth).length })).sort((a, b) => b.n - a.n);
  const title = `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;


  return (
    <Screen>
      <TopBar title={title} />
      <Txt v="displayM">Your {MONTHS[Number(m.slice(5, 7)) - 1]}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <StatBox v={String(checkIns)} l="Habit check-ins" width="48.5%" />
        <StatBox v={xp.toLocaleString('en-US')} l="XP earned" width="48.5%" />
        <StatBox v={String(proofs.length)} l="Proof recorded" width="48.5%" />
        <StatBox v={effort ? `${effort}/5` : '–'} l="Average effort" width="48.5%" />
        <StatBox v={`${focus} h`} l="Focus time" width="48.5%" />
        <StatBox v={String(ach.length)} l="Achievements" width="48.5%" />
      </View>
      {photos.length > 0 && (
        <>
          <SectionHeader title="Photos this month" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {photos.map((p) => <Pressable key={p.id} onPress={() => router.push(`/proof/${p.id}` as never)}><Image source={{ uri: p.uri }} style={{ width: 96, height: 128, borderRadius: 12 }} contentFit="cover" /></Pressable>)}
          </ScrollView>
        </>
      )}
      {habits.length > 0 && (
        <>
          <SectionHeader title="Habits" />
          <Card style={{ gap: 8 }}>{habits.slice(0, 6).map(({ h, n }) => <Row key={h.id} between><Txt v="bodyM" style={{ flex: 1 }} numberOfLines={1}>{h.title}</Txt><Txt v="bodyS" color={colors.textSecondary}>{n}× · best streak {bestStreakOf(h, s)}</Txt></Row>)}</Card>
        </>
      )}
      {ms.length > 1 && (
        <Card><Txt v="bodyS" color={colors.textSecondary}>Weight {ms[0].weight ?? '–'} → {ms.at(-1)!.weight ?? '–'} · waist {ms[0].waist ?? '–'} → {ms.at(-1)!.waist ?? '–'}</Txt></Card>
      )}
      {ach.length > 0 && (
        <>
          <SectionHeader title="Unlocked" />
          <Card style={{ gap: 6 }}>{ach.map((a) => <Txt key={a.id} v="bodyM">{a.name} <Txt v="bodyS" color={colors.textTertiary}>· {a.detail}</Txt></Txt>)}</Card>
        </>
      )}
      <Txt v="caption" color={colors.textTertiary} center>Built only from what you recorded. Private to you.</Txt>
    </Screen>
  );
}
