import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { reviewWeek } from '@/components/daily';
import { StatBox } from '@/components/transformation';
import { Icon } from '@/components/icon';
import { Button, Card, Chip, Row, Screen, SectionHeader, success, TopBar, Txt } from '@/components/ui';
import { ACHIEVEMENTS } from '@/data/content';
import { addDays, dateKey, prettyDate } from '@/lib/dates';
import { bestStreakOf, isArchived, plannedOn, streakOf, weekStart } from '@/lib/habits';
import { streak, useApp } from '@/store/app';
import { colors, radius, type } from '@/theme';

type S = ReturnType<typeof useApp.getState>;

/** Everything that happened in one week (Mon–Sun), from real records only. */
function weekStats(s: S, week: string) {
  const today = dateKey();
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i)).filter((d) => d <= today);
  const inWeek = (d: string) => d >= week && d <= addDays(week, 6);
  const habits = s.habits.filter((h) => !isArchived(h));
  let planned = 0; let done = 0;
  const per = habits.map((h) => {
    const p = days.filter((d) => plannedOn(h, d) && !s.paused.includes(d)).length;
    const dn = (s.completions[h.id] ?? []).filter(inWeek).length;
    planned += p; done += Math.min(dn, p || dn);
    return { h, planned: p, done: dn, rate: p ? dn / p : null };
  });
  return {
    planned, done, rate: planned ? Math.round((done / planned) * 100) : 0,
    checkIns: Object.values(s.completions).reduce((a, l) => a + l.filter(inWeek).length, 0),
    evenings: Object.entries(s.daily).filter(([d, x]) => inWeek(d) && x.evening).length,
    proofs: s.proofs.filter((p) => inWeek(p.date)).length,
    workouts: s.workouts.filter((w) => inWeek(w.date)).length,
    focus: s.focus.filter((f) => inWeek(f.date)).reduce((a, f) => a + f.minutes, 0),
    xp: s.xp.filter((e) => inWeek(e.date)).reduce((a, e) => a + e.amount, 0),
    achievements: ACHIEVEMENTS.filter((a) => s.achievements[a.id] && inWeek(dateKey(new Date(s.achievements[a.id])))),
    per,
  };
}

/** The weekly transformation review: what you did, where you improved, what's next. */
export default function Review() {
  const { week: w } = useLocalSearchParams<{ week?: string }>();
  const s = useApp();
  const week = w ?? reviewWeek() ?? weekStart(dateKey());
  const existing = s.reviews.find((r) => r.week === week);
  const st = weekStats(s, week);
  const prev = weekStats(s, addDays(week, -7));
  const delta = prev.planned ? st.rate - prev.rate : null;
  const best = s.habits.filter((h) => !isArchived(h)).map((h) => ({ h, cur: streakOf(h, s).count, best: bestStreakOf(h, s) })).sort((a, b) => b.cur - a.cur)[0];
  const attention = st.per.filter((x) => x.rate !== null && x.rate < 0.6).sort((a, b) => (a.rate ?? 0) - (b.rate ?? 0)).slice(0, 2);
  const strong = st.per.filter((x) => x.rate !== null && x.rate >= 0.85).slice(0, 2);
  const [priorities, setPriorities] = useState<string[]>(existing?.priorities ?? []);
  const [custom, setCustom] = useState('');
  const [note, setNote] = useState(existing?.note ?? '');

  // A plain-language reflection, written from the numbers (no AI).
  const reflection = [
    st.done > 0 ? `You showed up ${st.checkIns} times this week${st.planned ? ` and kept ${st.rate}% of your scheduled habits` : ''}.` : 'This week was quiet — and that’s okay. What matters is the next step.',
    delta !== null && delta > 0 ? `That’s ${delta}% better than last week.` : delta !== null && delta < 0 ? `A little lower than last week (${Math.abs(delta)}%), which happens. Patterns matter more than single weeks.` : '',
    strong.length ? `Strongest: ${strong.map((x) => x.h.title).join(' and ')}.` : '',
    attention.length ? `Worth more attention: ${attention.map((x) => x.h.title).join(' and ')} — consider a smaller version or a better time.` : '',
  ].filter(Boolean).join(' ');

  const suggestions = [...new Set([...attention.map((x) => `Show up for ${x.h.title}`), 'Sleep before 23:00', 'Do the evening check-in daily', 'Take a progress photo'])].filter((x) => !priorities.includes(x)).slice(0, 4);
  const toggle = (p: string) => setPriorities(priorities.includes(p) ? priorities.filter((x) => x !== p) : priorities.length >= 2 ? [priorities[1], p] : [...priorities, p]);

  return (
    <Screen footer={<Button label={existing ? 'Update my review' : 'Save review · set next week'} disabled={priorities.length === 0} onPress={() => { success(); s.submitReview({ week, priorities, note: note.trim() || undefined, stats: { habits: st.checkIns, planned: st.planned, proofs: st.proofs, achievements: st.achievements.length, xp: st.xp, best: s.bestStreak } }); if (router.canGoBack()) router.back(); else router.replace('/'); }} />}>
      <TopBar title="Weekly review" />
      <Txt v="hudS" color={colors.accentLight}>{prettyDate(week).toUpperCase()} – {prettyDate(addDays(week, 6)).toUpperCase()}</Txt>
      <Txt v="displayM">Your week</Txt>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <StatBox v={`${st.rate}%`} l="Habits kept" width="31%" size="hudM" />
        <StatBox v={String(st.checkIns)} l="Check-ins" width="31%" size="hudM" />
        <StatBox v={String(streak(s))} l="Day streak" width="31%" size="hudM" />
        <StatBox v={String(st.workouts)} l="Workouts" width="31%" size="hudM" />
        <StatBox v={`${Math.round(st.focus / 6) / 10}h`} l="Focus time" width="31%" size="hudM" />
        <StatBox v={String(st.proofs)} l="Proof" width="31%" size="hudM" />
      </View>

      <Card>
        <Row gap={8}><Icon name="sparkles" size={16} color={colors.accentLight} /><Txt v="hudS" color={colors.accentLight}>REFLECTION</Txt></Row>
        <Txt v="bodyM" style={{ lineHeight: 22 }}>{reflection}</Txt>
        {best && best.cur > 0 && <Txt v="bodyS" color={colors.textSecondary}>Longest run going: {best.h.title}, {best.cur} days (best {best.best}).</Txt>}
        {st.achievements.length > 0 && <Txt v="bodyS" color={colors.textSecondary}>Unlocked: {st.achievements.map((a) => a.name).join(', ')}.</Txt>}
      </Card>

      {st.per.length > 0 && (
        <>
          <SectionHeader title="Habit by habit" />
          <Card style={{ gap: 10 }}>
            {st.per.filter((x) => x.planned > 0 || x.done > 0).map((x) => (
              <View key={x.h.id} style={{ gap: 4 }}>
                <Row between><Txt v="bodyM" style={{ flex: 1 }} numberOfLines={1}>{x.h.title}</Txt><Txt v="bodyS" color={colors.textSecondary}>{x.done}{x.planned ? `/${x.planned}` : ''}</Txt></Row>
                <View style={{ height: 5, borderRadius: 3, backgroundColor: colors.bgRaised, overflow: 'hidden' }}><View style={{ width: `${Math.min(100, (x.rate ?? 1) * 100)}%`, height: 5, backgroundColor: (x.rate ?? 1) >= 0.6 ? colors.accent : colors.textTertiary }} /></View>
              </View>
            ))}
          </Card>
        </>
      )}

      <SectionHeader title="Next week’s focus (1–2)" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {[...priorities, ...suggestions].map((p) => <Chip key={p} label={p} selected={priorities.includes(p)} onPress={() => toggle(p)} />)}
      </View>
      <TextInput maxFontSizeMultiplier={1.3} value={custom} onChangeText={setCustom} placeholder="Or write your own and press enter" placeholderTextColor={colors.textTertiary} onSubmitEditing={() => { if (custom.trim()) { toggle(custom.trim()); setCustom(''); } }}
        style={[type.bodyM, { color: colors.textPrimary, height: 50, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }]} />
      <TextInput maxFontSizeMultiplier={1.3} value={note} onChangeText={setNote} multiline placeholder="Anything else you noticed this week? (optional)" placeholderTextColor={colors.textTertiary}
        style={[type.bodyM, { color: colors.textPrimary, minHeight: 80, padding: 14, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder, textAlignVertical: 'top' }]} />
      <Txt v="caption" color={colors.textTertiary} center>Your focus shows on Home all next week. Saving records a personal milestone.</Txt>
    </Screen>
  );
}
