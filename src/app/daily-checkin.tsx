import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { MOODS } from '@/components/transformation';
import { Button, Chip, Row, Screen, success, tap, TopBar, Txt } from '@/components/ui';
import { addDays, dateKey } from '@/lib/dates';
import { isArchived, statusOn } from '@/lib/habits';
import { dayStats, isDone, useApp } from '@/store/app';
import { colors, radius, type } from '@/theme';

const KEPT = [{ id: 'yes', label: 'Yes' }, { id: 'partly', label: 'Partly' }, { id: 'no', label: 'Not this time' }] as const;
const goBack = () => { if (router.canGoBack()) router.back(); else router.replace('/'); };

/** The daily check-in: a few taps in the morning, a few in the evening. Never a questionnaire. */
export default function DailyCheckIn() {
  const { when } = useLocalSearchParams<{ when?: 'morning' | 'evening' }>();
  const evening = when === 'evening' || (!when && new Date().getHours() >= 17);
  return evening ? <Evening /> : <Morning />;
}

const field = [type.bodyM, { color: colors.textPrimary, minHeight: 52, padding: 14, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder, textAlignVertical: 'top' as const }];

function Morning() {
  const s = useApp();
  const today = dateKey();
  const prev = s.daily[today]?.morning;
  const open = s.habits.filter((h) => !isArchived(h) && statusOn(h, s, today) === 'pending');
  const y = dayStats(s, addDays(today, -1));
  // Pre-filled from what actually happened yesterday; the user only confirms.
  const auto = y.planned === 0 ? 'yes' : y.done >= y.planned ? 'yes' : y.done > 0 ? 'partly' : 'no';
  const [mood, setMood] = useState(prev?.mood ?? 3);
  const [mission, setMission] = useState(prev?.mission ?? '');
  const [kept, setKept] = useState<'yes' | 'partly' | 'no'>(prev?.keptYesterday ?? auto);
  const [grateful, setGrateful] = useState(prev?.grateful ?? '');

  return (
    <Screen footer={<Button label="Start my day" disabled={!mission.trim()} onPress={() => { success(); s.checkMorning({ mood, mission: mission.trim(), keptYesterday: kept, grateful: grateful.trim() || undefined }); goBack(); }} />}>
      <TopBar title="Morning check-in" />
      <Txt v="headingM">How are you feeling?</Txt>
      <Row gap={6}>
        {MOODS.map((m, i) => (
          <Pressable key={m} accessibilityLabel={`Mood ${i + 1} of 5`} accessibilityState={{ selected: mood === i }} onPress={() => { tap(); setMood(i); }}
            style={{ flex: 1, height: 44, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: mood === i ? colors.accent : colors.glassCard, borderWidth: 1, borderColor: mood === i ? colors.accent : colors.glassBorder }}>
            <Txt v="bodyMStrong" color={mood === i ? colors.textOnAccent : colors.textSecondary}>{m}</Txt>
          </Pressable>
        ))}
      </Row>

      <Txt v="headingM">What’s your main mission today?</Txt>
      {open.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {open.slice(0, 5).map((h) => <Chip key={h.id} label={h.title} selected={mission === h.title} onPress={() => setMission(h.title)} />)}
        </View>
      )}
      <TextInput maxFontSizeMultiplier={1.3} value={mission} onChangeText={setMission} placeholder="Or the one thing you want to get done" placeholderTextColor={colors.textTertiary} style={field} />

      <Txt v="headingM">Did you keep your promises yesterday?</Txt>
      <Txt v="bodyS" color={colors.textSecondary}>{y.planned ? `Yesterday: ${y.done} of ${y.planned} habits done.` : 'Yesterday was a rest day.'} {kept === 'no' ? 'That’s okay. Today is a fresh page.' : ''}</Txt>
      <Row gap={8}>{KEPT.map((k) => <Chip key={k.id} label={k.label} selected={kept === k.id} onPress={() => setKept(k.id)} />)}</Row>

      <Txt v="headingM">Grateful for <Txt v="bodyS" color={colors.textTertiary}>(optional)</Txt></Txt>
      <TextInput maxFontSizeMultiplier={1.3} value={grateful} onChangeText={setGrateful} placeholder="One thing, however small" placeholderTextColor={colors.textTertiary} style={field} />
    </Screen>
  );
}

function Evening() {
  const s = useApp();
  const today = dateKey();
  const prev = s.daily[today]?.evening;
  const morning = s.daily[today]?.morning;
  const done = s.habits.filter((h) => isDone(s, h.id, today)).map((h) => h.title);
  const proofs = s.proofs.filter((p) => p.date === today).length;
  const [accomplished, setAccomplished] = useState(prev?.accomplished ?? done.join(', '));
  const [improve, setImprove] = useState(prev?.improve ?? '');
  const [effort, setEffort] = useState(prev?.effort ?? 3);

  return (
    <Screen footer={<Button label="Close the day" disabled={!accomplished.trim()} onPress={() => { success(); s.checkEvening({ accomplished: accomplished.trim(), improve: improve.trim(), effort }); goBack(); }} />}>
      <TopBar title="Evening check-in" />
      {morning && <Txt v="bodyS" color={colors.textSecondary}>This morning’s mission: <Txt v="bodyS" color={colors.textPrimary}>{morning.mission}</Txt></Txt>}
      <Txt v="headingM">What did you accomplish?</Txt>
      <TextInput maxFontSizeMultiplier={1.3} value={accomplished} onChangeText={setAccomplished} multiline placeholder="Workout, 20 pages, finished the report…" placeholderTextColor={colors.textTertiary} style={[field, { minHeight: 90 }]} />

      <Txt v="headingM">Any proof to record?</Txt>
      <Row gap={8}>
        <Button label={proofs ? `${proofs} recorded · add more` : 'Show your work'} kind="secondary" icon="image" style={{ flex: 1, height: 46 }} onPress={() => router.push('/proof/new' as never)} />
      </Row>
      <Txt v="caption" color={colors.textTertiary}>Optional. A photo, a number or a few words. Private unless you choose otherwise.</Txt>

      <Txt v="headingM">One thing to improve tomorrow</Txt>
      <TextInput maxFontSizeMultiplier={1.3} value={improve} onChangeText={setImprove} placeholder="Start earlier, phone in the other room…" placeholderTextColor={colors.textTertiary} style={field} />

      <Txt v="headingM">Happy with today’s effort?</Txt>
      <Row between>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} accessibilityLabel={`Effort ${n} of 5`} accessibilityState={{ selected: effort === n }} onPress={() => { tap(); setEffort(n); }}
            style={{ width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: effort === n ? colors.accent : colors.glassCard, borderWidth: 1, borderColor: effort === n ? colors.accent : colors.glassBorder }}>
            <Txt v="hudM" color={effort === n ? colors.textOnAccent : colors.textPrimary}>{n}</Txt>
          </Pressable>
        ))}
      </Row>
      <Row between><Txt v="caption" color={colors.textTertiary}>Not really</Txt><Txt v="caption" color={colors.textTertiary}>Gave it everything</Txt></Row>
    </Screen>
  );
}
