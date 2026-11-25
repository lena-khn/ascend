import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { habitColor } from '@/components/habits';
import { Icon } from '@/components/icon';
import { Button, IconTile, Row, success, tap, Txt } from '@/components/ui';
import { addDays, dateKey, prettyDate } from '@/lib/dates';
import { streakOf } from '@/lib/habits';
import { XP } from '@/lib/xp';
import { isDone, useApp } from '@/store/app';
import { colors, radius, type } from '@/theme';

const pad = (n: number) => String(n).padStart(2, '0');
const goBack = () => { if (router.canGoBack()) router.back(); else router.replace('/habits'); };

/**
 * The record sheet: confirm when you did it and leave a note. Opens from a long-press on a
 * habit, or a tap on a completed one (to edit or correct it).
 */
export default function LogHabit() {
  const { id, date: d } = useLocalSearchParams<{ id: string; date?: string }>();
  const s = useApp();
  const h = s.habits.find((x) => x.id === id);
  const today = dateKey();
  const date = d ?? today;
  const key = `${id}:${date}`;
  const done = isDone(s, id, date);
  const log = s.habitLogs[key];
  const late = date === addDays(today, -1);
  const editable = date === today || late;
  const start = log?.at ?? s.completedAt[key] ?? (late && h ? new Date(`${date}T${h.time}:00`).getTime() : null);
  const [mins, setMins] = useState(() => { const t = start === null ? new Date() : new Date(start); return t.getHours() * 60 + t.getMinutes(); });
  const [note, setNote] = useState(log?.note ?? '');
  if (!h) return null;

  const color = habitColor(h);
  const nowMins = new Date().getHours() * 60 + new Date().getMinutes();
  const maxMins = date === today ? nowMins : 1439;
  const at = new Date(`${date}T${pad(Math.floor(mins / 60))}:${pad(mins % 60)}:00`).getTime();
  const shift = (n: number) => { tap(); setMins((m) => Math.max(0, Math.min(maxMins, m + n))); };
  const k = streakOf(h, s);
  const canCorrect = done && (date === today || (late && !!log && dateKey(new Date(log.loggedAt)) === today));

  const save = () => {
    if (!editable) { goBack(); return; }
    if (done) s.editHabitLog(id, date, { at, note });
    else { success(); s.toggleHabit(id, date, { at, note }); }
    goBack();
  };

  return (
    <View style={{ flex: 1, padding: 20, gap: 16, backgroundColor: colors.bgSurface }}>
      <Row>
        <IconTile icon={h.icon} color={color} size={46} />
        <View style={{ flex: 1 }}>
          <Txt v="headingM">{h.title}</Txt>
          <Txt v="bodyS" color={colors.textTertiary}>{date === today ? 'Today' : prettyDate(date)} · {done ? 'Recorded' : late ? 'Log late · half XP' : `+${XP.habit[h.difficulty]} XP`} · {k.count}-{k.unit} streak</Txt>
        </View>
      </Row>

      {editable ? (
        <>
          <View style={{ gap: 8 }}>
            <Txt v="bodyS" color={colors.textSecondary}>Completed at</Txt>
            <Row between style={{ padding: 12, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
              <Pressable accessibilityLabel="30 minutes earlier" onPress={() => shift(-30)} style={stepBtn}><Txt v="bodyS">−30</Txt></Pressable>
              <Pressable accessibilityLabel="5 minutes earlier" onPress={() => shift(-5)} style={stepBtn}><Txt v="bodyS">−5</Txt></Pressable>
              <Txt v="hudL">{pad(Math.floor(mins / 60))}:{pad(mins % 60)}</Txt>
              <Pressable accessibilityLabel="5 minutes later" onPress={() => shift(5)} style={stepBtn}><Txt v="bodyS">+5</Txt></Pressable>
              <Pressable accessibilityLabel="30 minutes later" onPress={() => shift(30)} style={stepBtn}><Txt v="bodyS">+30</Txt></Pressable>
            </Row>
            {date === today && <Pressable onPress={() => { tap(); setMins(nowMins); }} style={{ alignSelf: 'flex-start' }}><Txt v="bodyS" color={colors.accentLight}>Set to now</Txt></Pressable>}
          </View>
          <View style={{ gap: 8 }}>
            <Txt v="bodyS" color={colors.textSecondary}>Note (optional)</Txt>
            <TextInput maxFontSizeMultiplier={1.3} value={note} onChangeText={setNote} multiline placeholder="How did it go? 25 pages, felt focused…" placeholderTextColor={colors.textTertiary}
              style={[type.bodyM, { color: colors.textPrimary, minHeight: 84, padding: 14, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder, textAlignVertical: 'top' }]} />
          </View>
          <Button label={done ? 'Save' : late ? 'Log for yesterday' : 'Complete'} icon={done ? undefined : 'check'} onPress={save} />
          {done && (
            <Button label={`Show your work${s.proofs.some((x) => x.habitId === id && x.date === date) ? ' · add more' : ''}`} kind="secondary" icon="image" onPress={() => router.replace(`/proof/new?habitId=${id}` as never)} />
          )}
          {canCorrect && (
            <Pressable onPress={() => { tap(); router.replace(`/correct?kind=habit&id=${id}&date=${date}` as never); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', padding: 6 }}>
              <Icon name="refresh" size={14} color={colors.textTertiary} /><Txt v="bodyS" color={colors.textTertiary}>Checked by mistake? Request a correction</Txt>
            </Pressable>
          )}
        </>
      ) : (
        <Txt v="bodyM" color={colors.textSecondary}>Past days are locked so your history stays real. {log?.note ? `Your note: “${log.note}”` : ''}</Txt>
      )}
    </View>
  );
}

const stepBtn = { height: 34, minWidth: 40, paddingHorizontal: 8, borderRadius: radius.pill, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' } as const;
