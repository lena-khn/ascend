import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Alert, Platform, Pressable, TextInput, View } from 'react-native';

import { Icon } from '@/components/icon';
import { PressScale } from '@/components/motion';
import { Button, Card, IconTile, Row, tap, Txt, Label } from '@/components/ui';
import { BEFORE, currentRun, EMOTIONS, PEOPLE, PLACES, setbackMessage, type DayMark, type TriggerInfo } from '@/lib/break-core';
import { addDays, dateKey, fromKey } from '@/lib/dates';
import { useApp } from '@/store/app';
import { colors, fonts, radius, tint, type } from '@/theme';

/** Wrapping row of single- or multi-select chips. The chosen ones fill white. */
export function Choices({ options, value, onChange, multi }: { options: string[]; value: string[]; onChange: (v: string[]) => void; multi?: boolean }) {
  return (
    <View accessibilityRole={multi ? undefined : 'radiogroup'} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {options.map((o) => {
        const on = value.includes(o);
        return <ChoiceChip key={o} label={o} on={on} multi={multi} onPress={() => onChange(multi ? (on ? value.filter((x) => x !== o) : [...value, o]) : on ? [] : [o])} />;
      })}
    </View>
  );
}

function ChoiceChip({ label, on, multi, onPress }: { label: string; on: boolean; multi?: boolean; onPress: () => void }) {
  return (
    <PressScale onPress={() => { tap(); onPress(); }} scaleTo={0.94} accessibilityRole={multi ? 'checkbox' : 'radio'} accessibilityState={{ checked: on }} accessibilityLabel={label}
      style={[{ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 36, paddingHorizontal: 13, borderRadius: radius.pill, borderWidth: 1,
        borderColor: on ? colors.accent : colors.borderStrong, backgroundColor: on ? colors.accent : 'transparent' }]}>
      <Txt v="bodyS" color={on ? colors.textOnAccent : colors.textPrimary} style={{ fontFamily: on ? fonts.semibold : fonts.medium, fontSize: 13 }}>{label}</Txt>
    </PressScale>
  );
}

export function Field({ value, onChangeText, placeholder, multiline }: { value: string; onChangeText: (t: string) => void; placeholder: string; multiline?: boolean }) {
  return (
    <TextInput maxFontSizeMultiplier={1.3} value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={colors.textTertiary} multiline={multiline}
      style={[type.bodyM, { color: colors.textPrimary, minHeight: multiline ? 84 : 48, paddingHorizontal: 16, paddingTop: multiline ? 12 : 0, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder, textAlignVertical: multiline ? 'top' : 'center' }]} />
  );
}

/** A quiet section: a small label, then its options. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Txt v="hudS" color={colors.textTertiary} style={{ letterSpacing: 1.2 }}>{title.toUpperCase()}</Txt>
      {children}
    </View>
  );
}

/** Triggers: situation, feelings, people, and what happened right before. Everything optional. */
export function TriggerForm({ value, onChange }: { value: TriggerInfo; onChange: (t: TriggerInfo) => void }) {
  const [customBefore, setCustomBefore] = useState(value.before && !BEFORE.includes(value.before) ? value.before : '');
  return (
    <View style={{ gap: 18 }}>
      <Group title="Feeling">
        <Choices multi options={EMOTIONS} value={value.emotions} onChange={(emotions) => onChange({ ...value, emotions })} />
      </Group>
      <Group title="Where">
        <Choices options={PLACES} value={value.place ? [value.place] : []} onChange={(v) => onChange({ ...value, place: v[0] })} />
      </Group>
      <Group title="With">
        <Choices options={PEOPLE} value={value.people ? [value.people] : []} onChange={(v) => onChange({ ...value, people: v[0] })} />
      </Group>
      <Group title="Right before">
        <Choices options={BEFORE} value={value.before && BEFORE.includes(value.before) ? [value.before] : []} onChange={(v) => { setCustomBefore(''); onChange({ ...value, before: v[0] }); }} />
        <Field value={customBefore} onChangeText={(t) => { setCustomBefore(t); onChange({ ...value, before: t }); }} placeholder="Or in your words" />
      </Group>
    </View>
  );
}

/** Five-point scale (intensity, how you feel). */
export function Scale({ value, onChange, low, high }: { value: number; onChange: (n: number) => void; low: string; high: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Row gap={8}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} accessibilityRole="button" accessibilityState={{ selected: value === n }} accessibilityLabel={`${n} of 5`} onPress={() => { tap(); onChange(n); }}
            style={{ flex: 1, height: 44, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: value === n ? colors.accent : colors.glassCard, borderWidth: 1, borderColor: value === n ? colors.accent : colors.glassBorder }}>
            <Txt v="hudM" color={value === n ? colors.textOnAccent : colors.textPrimary}>{n}</Txt>
          </Pressable>
        ))}
      </Row>
      <Row between><Txt v="caption" color={colors.textTertiary}>{low}</Txt><Txt v="caption" color={colors.textTertiary}>{high}</Txt></Row>
    </View>
  );
}

/** Calendar of the last weeks: green = in control, soft red = setback, grey = not recorded. */
export function ControlCalendar({ marks, weeks = 6, start }: { marks: Record<string, DayMark>; weeks?: number; start: string }) {
  const today = dateKey();
  const end = addDays(today, 6 - fromKey(today).getDay()); // end on Saturday
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(end, i - (weeks * 7 - 1)));
  return (
    <View style={{ gap: 6 }}>
      <Row gap={4}>{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <Txt key={i} v="caption" color={colors.textTertiary} style={{ flex: 1, textAlign: 'center' }}>{d}</Txt>)}</Row>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {days.map((d) => {
          const m = marks[d];
          const future = d > today;
          const before = d < start;
          const bg = m === 'clean' ? tint(colors.success, 0.75) : m === 'setback' ? tint(colors.danger, 0.4) : future || before ? 'transparent' : colors.bgElevated;
          return (
            <View key={d} style={{ width: `${100 / 7}%`, padding: 2 }}>
              <View accessibilityLabel={`${d}: ${m === 'clean' ? 'in control' : m === 'setback' ? 'setback' : future ? 'upcoming' : 'not recorded'}`}
                style={{ aspectRatio: 1, borderRadius: 8, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', borderWidth: d === today ? 1.5 : 0, borderColor: colors.accent }}>
                <Txt v="caption" color={m === 'clean' ? colors.bgBase : future || before ? colors.textTertiary : colors.textSecondary}>{fromKey(d).getDate()}</Txt>
              </View>
            </View>
          );
        })}
      </View>
      <Row gap={14}>
        <Legend color={tint(colors.success, 0.75)} label="In control" />
        <Legend color={tint(colors.danger, 0.4)} label="Setback" />
        <Legend color={colors.bgElevated} label="Not recorded" />
      </Row>
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return <Row gap={6}><View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} /><Txt v="caption" color={colors.textTertiary}>{label}</Txt></Row>;
}

export function Stat({ value, label }: { value: string | number; label: string }) {
  return (
    <View style={{ flex: 1, padding: 12, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder, gap: 2 }}>
      <Txt v="hudL">{value}</Txt>
      <Txt v="caption" color={colors.textTertiary}>{label}</Txt>
    </View>
  );
}

/** After a setback: what still counts, what triggered it, one next step, and the choice to restart. */
export function SetbackResponse({ habitId, trigger, onDone }: { habitId: string; trigger: TriggerInfo; onDone: () => void }) {
  const st = useApp((s) => s.breaks);
  const restart = useApp((s) => s.restartBreakChallenge);
  const h = st.habits.find((x) => x.id === habitId);
  const [restarted, setRestarted] = useState(false);
  if (!h) return null;
  const msg = setbackMessage(h, st, { trigger }, dateKey());
  const ch = st.challenges.find((c) => c.habitId === habitId && !c.completedAt);
  return (
    <View style={{ gap: 12 }}>
      <Card>
        <Row gap={8}><Icon name="heart" size={16} color={colors.accentLight} /><Txt v="hudS" color={colors.accentLight}>RECORDED HONESTLY</Txt></Row>
        {msg.lines.map((l, i) => <Txt key={i} v="bodyM">{l}</Txt>)}
        <Txt v="bodyS" color={colors.textSecondary}>{msg.nextStep}</Txt>
      </Card>
      {ch && !restarted && ch.startDate !== dateKey() && (
        <Row gap={8}>
          <Button label="Continue challenge" style={{ flex: 1 }} onPress={onDone} />
          <Button label="Restart it" kind="secondary" style={{ flex: 1 }} onPress={() => { restart(ch.id); setRestarted(true); }} />
        </Row>
      )}
      {restarted && <Txt v="bodyS" color={colors.success}>Restarted from today. Your earlier attempt is kept in your history.</Txt>}
      {(!ch || restarted || ch.startDate === dateKey()) && <Button label="Keep going" onPress={onDone} />}
      <Button label="See my plan" kind="ghost" onPress={() => router.replace(`/break/${habitId}` as never)} />
    </View>
  );
}

/** Confirm a destructive action (works on web too). */
export function confirmDelete(title: string, body: string, run: () => void, action = 'Delete') {
  if (Platform.OS === 'web') { if (window.confirm(`${title}

${body}`)) run(); return; }
  Alert.alert(title, body, [{ text: 'Cancel', style: 'cancel' }, { text: action, style: 'destructive', onPress: run }]);
}

/** Build good habits, break bad ones: the way into Break Bad Habits, with the urge button one tap away. */
export function BreakEntry() {
  const breaks = useApp((x) => x.breaks);
  const live = breaks.habits.filter((h) => !h.archivedAt);
  const today = dateKey();
  const open = live.filter((h) => !breaks.marks[h.id]?.[today]).length;
  return (
    <Card onPress={() => router.push('/break' as never)} style={{ paddingVertical: 12 }}>
      <Row>
        <IconTile icon="shield" color={colors.accent} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="bodyMStrong">Break Bad Habits</Txt>
          <Txt v="bodyS" color={colors.textTertiary}>{live.length ? `${live.length} habit${live.length > 1 ? 's' : ''} you’re changing${open ? ` · ${open} to check in` : ' · all checked in'}` : 'Reduce or stop a habit that holds you back'}</Txt>
        </View>
        {live.length > 0 ? (
          <Pressable accessibilityRole="button" accessibilityLabel="I’m having an urge" onPress={() => { tap(); router.push('/break/urge' as never); }} style={{ height: 32, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.accent, justifyContent: 'center' }}>
            <Txt v="caption" color={colors.textOnAccent} style={{ fontWeight: '700' }}>Urge?</Txt>
          </Pressable>
        ) : <Icon name="chevR" size={18} color={colors.textTertiary} />}
      </Row>
    </Card>
  );
}

/** Top of the Habits tab: build good habits here, or switch to breaking bad ones. */
export function BuildBreakSwitch() {
  const open = useApp((x) => x.breaks.habits.filter((h) => !h.archivedAt && !x.breaks.marks[h.id]?.[dateKey()]).length);
  const seg = (label: string, icon: 'flame' | 'shield', on: boolean, onPress?: () => void, badge?: number) => (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label} onPress={() => { tap(); onPress?.(); }}
      style={{ flex: 1, minWidth: 0, minHeight: 44, paddingHorizontal: 8, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: on ? colors.accent : 'transparent' }}>
      <Icon name={icon} size={16} color={on ? colors.textOnAccent : colors.textPrimary} />
      <Label v="bodyMStrong" color={on ? colors.textOnAccent : colors.textPrimary} style={{ flexShrink: 1, fontSize: 13.5 }}>{label}</Label>
      {!!badge && <View style={{ minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center' }}><Txt v="caption" color={colors.bgBase} style={{ fontWeight: '700' }}>{badge}</Txt></View>}
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', padding: 4, borderRadius: radius.pill, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
      {seg('Build good habits', 'flame', true)}
      {seg('Break bad habits', 'shield', false, () => router.push('/break' as never), open)}
    </View>
  );
}

/**
 * Home's "Habits to break": each habit you're changing with today's honest check-in, one tap for
 * "In control", one for a setback (which opens the kind setback flow). Plus your quit timer and the
 * urge button. Private: nothing here is shared or ranked. Hidden until you've started one, except
 * for a single quiet line that opens Break Bad Habits.
 */
export function BreakToday({ quitCard }: { quitCard?: ReactNode }) {
  const breaks = useApp((x) => x.breaks);
  const mark = useApp((x) => x.markBreakDay);
  const today = dateKey();
  const yesterday = addDays(today, -1);
  const live = breaks.habits.filter((h) => !h.archivedAt);
  if (!live.length && !quitCard) {
    return (
      <Pressable accessibilityRole="button" onPress={() => { tap(); router.push('/break' as never); }} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44 }}>
        <Icon name="shield" size={14} color={colors.textSecondary} />
        <Txt v="bodyS" color={colors.textSecondary}>Want to stop or cut down a habit? Start here</Txt>
        <Icon name="chevR" size={13} color={colors.textTertiary} />
      </Pressable>
    );
  }
  return (
    <View style={{ gap: 8 }}>
      <Row between>
        <Row gap={8}><Txt v="headingM">Habits to break</Txt><Icon name="lock" size={12} color={colors.textTertiary} /></Row>
        <Pressable accessibilityRole="button" accessibilityLabel="I’m having an urge" onPress={() => { tap(); router.push('/break/urge' as never); }}
          style={{ height: 32, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.accent, justifyContent: 'center' }}>
          <Txt v="caption" color={colors.textOnAccent} style={{ fontFamily: fonts.bold }}>Having an urge?</Txt>
        </Pressable>
      </Row>
      {quitCard}
      {live.map((h) => {
        const marks = breaks.marks[h.id];
        const run = currentRun(marks, today);
        // Yesterday first if it was never answered (and today isn't yet), same rule as the Break hub.
        const day = h.startDate <= yesterday && !marks?.[yesterday] && !marks?.[today] ? yesterday : today;
        const m = marks?.[day];
        const when = day === today ? 'today' : 'yesterday';
        return (
          <View key={h.id} style={{ gap: 10, padding: 12, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`${h.title}: ${run} days in control. Open details.`} onPress={() => { tap(); router.push(`/break/${h.id}` as never); }}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.7 : 1 })}>
              <IconTile icon={h.icon} color={colors.accent} size={38} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt v="bodyMStrong" numberOfLines={1}>{h.title}</Txt>
                <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{run} day{run === 1 ? '' : 's'} in control · {h.goal === 'stop' ? 'stopping' : 'cutting down'}</Txt>
              </View>
              <Icon name="chevR" size={14} color={colors.textTertiary} />
            </Pressable>
            {m ? (
              <Txt v="bodyS" color={m === 'clean' ? colors.success : colors.textSecondary}>
                {m === 'clean' ? `In control ${when}. Well done.` : `Setback recorded ${when}. Your progress is still here.`}
              </Txt>
            ) : (
              <Row gap={8}>
                <Button label={day === today ? 'In control today' : 'In control yesterday'} icon="check" style={{ flex: 1, height: 42 }} onPress={() => { tap(); mark(h.id, day, 'clean'); }} />
                <Button label="Slipped" kind="secondary" style={{ height: 42, paddingHorizontal: 16 }} onPress={() => router.push(`/break/setback?habit=${h.id}&date=${day}` as never)} />
              </Row>
            )}
          </View>
        );
      })}
    </View>
  );
}
