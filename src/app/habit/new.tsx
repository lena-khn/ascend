import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Button, Card, Chip, IconTile, Input, Row, Screen, tap, Toggle, TopBar, Txt } from '@/components/ui';
import { categoryById, HABIT_CATEGORIES, HABIT_COLORS, HABIT_ICONS, SUGGESTED_HABITS, type HabitSuggestion } from '@/data/habits';
import { isArchived, isPausedNow } from '@/lib/habits';
import { FREE_LIMITS, XP, type Difficulty } from '@/lib/xp';
import { useApp, type Habit } from '@/store/app';
import { colors, radius, tint } from '@/theme';
import { track } from '@/lib/telemetry';

const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first
const REMIND = [{ label: 'Off', before: null }, { label: 'At the time', before: 0 }, { label: '10 min before', before: 10 }, { label: '30 min before', before: 30 }] as const;

type Freq = 'daily' | 'days' | 'weekly';
const goBack = () => { if (router.canGoBack()) router.back(); else router.replace('/journey?s=habits' as never); };

/** Popular starting points, shown as one row of chips (never a long list to wade through). */
const QUICK = ['Drink 2 L of water', 'Read 20 pages', 'Morning walk, 15 min', 'Stretch for 10 minutes', 'Make my bed', 'Study block, 45 min'];

/** A sensible category (and so icon and skill) from the name, until the person picks one. */
const GUESS: [RegExp, string][] = [
  [/run|walk|gym|push|lift|workout|train|yoga|stretch|squat|steps|swim|bike|cycl/i, 'fitness'],
  [/water|eat|vegetable|fruit|vitamin|cook|meal|sugar|diet|protein/i, 'health'],
  [/read|book|page/i, 'reading'],
  [/study|learn|course|flashcard|word|language|practice|piano|guitar|code/i, 'study'],
  [/sleep|bed|nap/i, 'sleep'],
  [/meditat|journal|gratitude|breath|therapy|mood/i, 'mind'],
  [/pray|quran|bible|church|mosque|scripture|dhikr/i, 'spirituality'],
  [/save|budget|money|invest|spend/i, 'finance'],
  [/skin|groom|shave|teeth|floss|hair/i, 'skincare'],
  [/call|friend|family|message|social/i, 'social'],
  [/email|plan|focus|inbox|desk|work/i, 'productivity'],
];
const guessCategory = (title: string) => GUESS.find(([re]) => re.test(title))?.[1] ?? 'discipline';

function confirm(title: string, body: string, ok: string, run: () => void) {
  if (Platform.OS === 'web') { if (window.confirm(`${title}\n\n${body}`)) run(); return; }
  Alert.alert(title, body, [{ text: 'Cancel', style: 'cancel' }, { text: ok, style: 'destructive', onPress: run }]);
}

/** Create or edit a habit (`?id=` edits, `?suggest=` pre-fills from a suggestion). */
export default function HabitForm() {
  const { id, suggest } = useLocalSearchParams<{ id?: string; suggest?: string }>();
  const s = useApp();
  const editing = id ? s.habits.find((h) => h.id === id) : undefined;
  const seed = !editing && suggest ? SUGGESTED_HABITS.find((x) => x.title === suggest) : undefined;
  const atLimit = !editing && !s.profile.premium && s.habits.filter((h) => !isArchived(h)).length >= FREE_LIMITS.habits;

  const init = (h?: Partial<Omit<Habit, 'freq'>> & Partial<Omit<HabitSuggestion, 'freq'>> & { freq?: Freq }) => ({
    title: h?.title ?? '',
    kind: (h?.kind ?? 'build') as 'build' | 'break',
    category: h?.category ?? 'discipline',
    icon: h?.icon ?? 'check',
    color: h?.color ?? HABIT_COLORS[0],
    difficulty: (h?.difficulty ?? 'easy') as Difficulty,
    freq: (h?.freq ?? (h?.days && h.days.length < 7 ? 'days' : 'daily')) as Freq,
    days: h?.days ?? [0, 1, 2, 3, 4, 5, 6],
    perWeek: h?.perWeek ?? 3,
    time: h?.time ?? '07:00',
    remind: ((h as Habit | undefined)?.remind ? (h as Habit).remind!.before : 10) as number | null,
    why: h?.why ?? '',
    cue: (h as Habit | undefined)?.cue ?? '',
    // Spiritual practices start private; everything else is the user's choice.
    shared: (h as Habit | undefined)?.private !== undefined ? !(h as Habit).private : h?.category !== 'spirituality',
    routineId: (h as Habit | undefined)?.routineId,
  });
  const [f, setF] = useState(() => init(editing ?? seed));
  // New habits ask only for a name, how often and a reminder. Everything else waits under "More options".
  const [more, setMore] = useState(!!editing);
  const [picked, setPicked] = useState(!!editing || !!seed); // category chosen (by a suggestion or by hand)
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));

  const pick = (x: HabitSuggestion) => { tap(); setF(init({ ...x, color: f.color })); setPicked(true); };
  const setCategory = (cid: string) => {
    const c = categoryById(cid)!;
    setPicked(true);
    set({ category: cid, icon: f.icon === categoryById(f.category)?.icon || !f.title ? c.icon : f.icon, shared: cid === 'spirituality' ? false : f.shared });
  };
  const setTitle = (t: string) => {
    if (picked) { set({ title: t }); return; }
    const c = categoryById(guessCategory(t))!;
    set({ title: t, category: c.id, icon: c.icon, shared: c.id !== 'spirituality' });
  };
  const shiftTime = (min: number) => {
    const [h, m] = f.time.split(':').map(Number);
    const t = (h * 60 + m + min + 1440) % 1440;
    set({ time: `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}` });
  };

  const days = f.freq === 'daily' || f.freq === 'weekly' ? [0, 1, 2, 3, 4, 5, 6] : [...f.days].sort();
  const valid = f.title.trim().length > 0 && days.length > 0;

  const save = () => {
    if (atLimit) { router.push('/premium?feature=limits'); return; }
    if (!valid) return;
    const cat = categoryById(f.category)!;
    const data = {
      title: f.title.trim(), kind: f.kind, pillar: cat.pillar, category: f.category, icon: f.icon, color: f.color, difficulty: f.difficulty,
      freq: f.freq, days, perWeek: f.freq === 'weekly' ? f.perWeek : undefined, time: f.time,
      remind: { before: f.remind, overdue: f.remind !== null }, why: f.why.trim() || undefined, cue: f.cue.trim() || undefined, private: !f.shared, routineId: f.routineId,
    } satisfies Partial<Habit>;
    if (editing) {
      s.updateHabit(editing.id, data);
    } else {
      const nid = s.addHabit(data, { byUser: true });
      track('habit_created', { freq: f.freq, more_options: more, suggestion: picked && !editing });
      if (f.routineId) useApp.setState((st) => ({ routines: st.routines.map((r) => (r.id === f.routineId ? { ...r, habitIds: [...r.habitIds, nid] } : r)) }));
      // Land on the habit tracker so the new habit is right there, wherever it was created from.
      router.replace('/journey?s=habits' as never);
      return;
    }
    goBack();
  };

  return (
    <Screen footer={<Button label={atLimit ? `Free plan: ${FREE_LIMITS.habits} active habits · see Premium` : editing ? 'Save changes' : 'Create habit'} onPress={save} disabled={!atLimit && !valid} />}>
      <TopBar title={editing ? 'Edit habit' : 'New habit'} />

      {/* Name first, with a few one-tap ideas */}
      <Row>
        <IconTile icon={f.icon} color={f.color} size={52} />
        <View style={{ flex: 1 }}>
          <Input label={f.kind === 'build' ? 'Habit name' : 'Habit to reduce'} value={f.title} onChangeText={setTitle} placeholder={f.kind === 'build' ? 'e.g. Read 20 pages' : 'e.g. Scrolling after 10 PM'} />
        </View>
      </Row>
      {!editing && !f.title && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {QUICK.map((t) => SUGGESTED_HABITS.find((x) => x.title === t)).filter((x): x is HabitSuggestion => !!x).map((x) => <Chip key={x.title} label={x.title} onPress={() => pick(x)} />)}
        </View>
      )}

      <Label text="How often" />
      <Row gap={8}>
        <Chip label="Every day" selected={f.freq === 'daily'} onPress={() => set({ freq: 'daily' })} />
        <Chip label="Specific days" selected={f.freq === 'days'} onPress={() => set({ freq: 'days', days: f.days.length === 7 ? [1, 2, 3, 4, 5] : f.days })} />
        <Chip label="Weekly" selected={f.freq === 'weekly'} onPress={() => set({ freq: 'weekly' })} />
      </Row>
      {f.freq === 'days' && (
        <>
          <Row between>
            {DAY_ORDER.map((i) => <Chip key={i} label={DAYS[i]} selected={f.days.includes(i)} onPress={() => set({ days: f.days.includes(i) ? f.days.filter((x) => x !== i) : [...f.days, i] })} />)}
          </Row>
          <Txt v="caption" color={colors.textTertiary}>Days you don’t pick are rest days. They never count as missed.</Txt>
        </>
      )}
      {f.freq === 'weekly' && (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Txt v="bodyMStrong">{f.perWeek} times a week</Txt>
            <Txt v="caption" color={colors.textTertiary}>Any days you like. Streaks count in weeks.</Txt>
          </View>
          <Stepper onMinus={() => set({ perWeek: Math.max(1, f.perWeek - 1) })} onPlus={() => set({ perWeek: Math.min(6, f.perWeek + 1) })} />
        </Card>
      )}

      <Label text="Time & reminder" hint="Optional" />
      <Card style={{ gap: 12 }}>
        <Row between>
          <Txt v="hudL">{f.time}</Txt>
          <Row gap={6}>
            <Pressable onPress={() => { tap(); shiftTime(-60); }} style={timeBtn}><Txt v="bodyS">−1h</Txt></Pressable>
            <Pressable onPress={() => { tap(); shiftTime(-15); }} style={timeBtn}><Txt v="bodyS">−15</Txt></Pressable>
            <Pressable onPress={() => { tap(); shiftTime(15); }} style={timeBtn}><Txt v="bodyS">+15</Txt></Pressable>
            <Pressable onPress={() => { tap(); shiftTime(60); }} style={timeBtn}><Txt v="bodyS">+1h</Txt></Pressable>
          </Row>
        </Row>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {REMIND.map((r) => <Chip key={r.label} label={r.label} selected={f.remind === r.before} onPress={() => set({ remind: r.before })} />)}
        </View>
        <Txt v="caption" color={colors.textTertiary}>Friendly nudges only, and never during your quiet hours.</Txt>
      </Card>

      {!more ? (
        <Pressable accessibilityRole="button" onPress={() => { tap(); setMore(true); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}>
          <Icon name="chevR" size={16} color={colors.textSecondary} />
          <Txt v="bodyMStrong" color={colors.textSecondary}>More options</Txt>
          <Txt v="caption" color={colors.textTertiary} style={{ flex: 1 }} numberOfLines={1}>Category, icon, effort, why, privacy</Txt>
        </Pressable>
      ) : (
        <>
      <Row gap={8}>
        <Chip label="Build a habit" selected={f.kind === 'build'} onPress={() => set({ kind: 'build' })} />
        <Chip label="Break a habit" selected={f.kind === 'break'} onPress={() => set({ kind: 'break' })} />
      </Row>
      <Label text="Category" hint="Feeds the matching character skill" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {HABIT_CATEGORIES.map((c) => <Chip key={c.id} label={c.name} selected={f.category === c.id} onPress={() => setCategory(c.id)} />)}
      </View>

      <Label text="Icon" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {HABIT_ICONS.map((ic) => (
          <Pressable key={ic} accessibilityLabel={`Icon ${ic}`} accessibilityState={{ selected: f.icon === ic }} onPress={() => { tap(); set({ icon: ic }); }}
            style={{ width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: f.icon === ic ? tint(f.color, 0.2) : colors.glassCard, borderWidth: 1, borderColor: f.icon === ic ? f.color : colors.glassBorder }}>
            <Icon name={ic} size={20} color={f.icon === ic ? f.color : colors.textSecondary} />
          </Pressable>
        ))}
      </View>

      <Label text="Colour" />
      <Row gap={10}>
        {HABIT_COLORS.map((c) => (
          <Pressable key={c} accessibilityLabel={`Colour ${c}`} accessibilityState={{ selected: f.color === c }} onPress={() => { tap(); set({ color: c }); }}
            style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c, borderWidth: f.color === c ? 3 : 0, borderColor: colors.bgBase, ...(f.color === c ? { transform: [{ scale: 1.12 }] } : null) }} />
        ))}
      </Row>

      <Label text="Effort" hint="Be honest: XP follows real effort" />
      <Row gap={8}>
        {(['easy', 'medium', 'hard'] as const).map((d) => <Chip key={d} label={`${d[0].toUpperCase()}${d.slice(1)} · ${XP.habit[d]} XP`} selected={f.difficulty === d} onPress={() => set({ difficulty: d })} />)}
      </Row>

      <Input label="Why does this matter to you?" value={f.why} onChangeText={(t) => set({ why: t })} placeholder="I want more energy for my kids" />
      <Input label="When and where (your cue)" value={f.cue} onChangeText={(t) => set({ cue: t })} placeholder={f.kind === 'build' ? 'After coffee, at my desk' : 'Phone charges outside the bedroom'} />

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Icon name={f.shared ? 'users' : 'lock'} size={18} color={colors.textSecondary} />
        <View style={{ flex: 1 }}>
          <Txt v="bodyMStrong">Visible to friends</Txt>
          <Txt v="caption" color={colors.textTertiary}>{f.shared ? 'Friends can see streak milestones on this habit.' : 'Private: only you see this habit.'}</Txt>
        </View>
        <Toggle value={f.shared} onChange={(v) => set({ shared: v })} label="Visible to friends" />
      </Card>

      {s.routines.length > 0 && !editing && (
        <>
          <Label text="Add to a routine" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label="None" selected={!f.routineId} onPress={() => set({ routineId: undefined })} />
            {s.routines.map((r) => <Chip key={r.id} label={r.name} selected={f.routineId === r.id} onPress={() => set({ routineId: r.id })} />)}
          </View>
        </>
      )}

        </>
      )}

      {editing && <Manage habit={editing} />}
      <View style={{ height: 8 }} />
    </Screen>
  );
}

const timeBtn = { height: 34, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: colors.bgElevated, justifyContent: 'center' } as const;

function Label({ text, hint }: { text: string; hint?: string }) {
  return (
    <Row between style={{ marginBottom: -6 }}>
      <Txt v="bodyS" color={colors.textSecondary}>{text}</Txt>
      {hint && <Txt v="caption" color={colors.textTertiary}>{hint}</Txt>}
    </Row>
  );
}

function Stepper({ onMinus, onPlus }: { onMinus: () => void; onPlus: () => void }) {
  return (
    <Row gap={6}>
      <Pressable accessibilityLabel="Fewer" onPress={() => { tap(); onMinus(); }} style={[timeBtn, { width: 36, alignItems: 'center' }]}><Txt v="headingM">−</Txt></Pressable>
      <Pressable accessibilityLabel="More" onPress={() => { tap(); onPlus(); }} style={[timeBtn, { width: 36, alignItems: 'center' }]}><Txt v="headingM">+</Txt></Pressable>
    </Row>
  );
}

/** Pause, archive or delete. Pausing and archiving keep every record; only delete removes it. */
function Manage({ habit }: { habit: Habit }) {
  const s = useApp();
  const paused = isPausedNow(habit);
  const archived = isArchived(habit);
  return (
    <Card style={{ gap: 10 }}>
      <Txt v="headingS">Manage</Txt>
      {!archived && (
        <Button kind="secondary" icon={paused ? 'play' : 'pause'} label={paused ? 'Resume habit' : 'Pause habit'} onPress={() => { if (paused) s.resumeHabit(habit.id); else s.pauseHabit(habit.id); goBack(); }} />
      )}
      <Txt v="caption" color={colors.textTertiary}>{paused ? 'Paused days never count as missed. Your streak picks up where it left off.' : 'Sick, travelling or taking a break? Pause it: no missed days, streak kept.'}</Txt>
      <Button kind="secondary" icon="archive" label={archived ? 'Restore habit' : 'Archive habit'} onPress={() => { if (archived) s.unarchiveHabit(habit.id); else s.archiveHabit(habit.id); goBack(); }} />
      <Button kind="ghost" icon="trash" label="Delete habit" onPress={() => confirm('Delete this habit?', 'Its history and streaks will be removed for good. Archive it instead to keep the records.', 'Delete', () => { s.removeHabit(habit.id); router.replace('/journey?s=habits' as never); })} />
    </Card>
  );
}
