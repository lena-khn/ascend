import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Field } from '@/components/break';
import { Option, Tray } from '@/components/choice';
import { PrivacyNote } from '@/components/community/empty';
import { Icon } from '@/components/icon';
import { PressScale } from '@/components/motion';
import { Button, Screen, SectionHeader, success, tap, TopBar, Txt } from '@/components/ui';
import { GENERIC_REPLACEMENTS, presetById, PRESETS, type BreakGoal, type BreakIcon } from '@/lib/break-core';
import { useApp } from '@/store/app';
import { colors, fonts, radius, type } from '@/theme';

/** Add (or edit) a habit you want to reduce or stop. Presets are only suggestions; everything is editable. */
export default function NewBadHabit() {
  const { preset: presetParam, id } = useLocalSearchParams<{ preset?: string; id?: string }>();
  const existing = useApp((s) => s.breaks.habits.find((h) => h.id === id));
  const add = useApp((s) => s.addBadHabit);
  const update = useApp((s) => s.updateBadHabit);
  const first = presetById(existing?.preset ?? presetParam);
  const [preset, setPreset] = useState<string | undefined>(first?.id);
  const [title, setTitle] = useState(existing?.title ?? first?.title ?? '');
  const [goal, setGoal] = useState<BreakGoal>(existing?.goal ?? first?.goal ?? 'reduce');
  const [limit, setLimit] = useState(existing?.limit ?? first?.limit ?? '');
  const [why, setWhy] = useState(existing?.why ?? '');
  const [reps, setReps] = useState<string[]>(existing?.replacements ?? first?.replacements.slice(0, 2) ?? []);
  const [custom, setCustom] = useState('');
  const icon: BreakIcon = existing?.icon ?? presetById(preset)?.icon ?? 'shield';
  const options = [...new Set([...reps, ...(presetById(preset)?.replacements ?? GENERIC_REPLACEMENTS)])];
  const note = presetById(preset)?.note;

  const pick = (pid: string | undefined) => {
    const p = presetById(pid);
    setPreset(pid);
    setTitle(p?.title ?? '');
    setGoal(p?.goal ?? 'reduce');
    setLimit(p?.limit ?? '');
    setReps(p?.replacements.slice(0, 2) ?? []);
  };

  const addCustom = () => {
    if (!custom.trim()) return;
    tap();
    setReps([...new Set([...reps, custom.trim()])]);
    setCustom('');
  };

  const save = () => {
    const data = { title: title.trim(), goal, limit: goal === 'reduce' ? limit.trim() || undefined : undefined, why: why.trim() || undefined, replacements: reps, icon };
    if (existing) update(existing.id, data);
    else {
      const nid = add({ ...data, preset });
      success();
      router.replace(`/break/${nid}` as never);
      return;
    }
    router.back();
  };

  return (
    <Screen footer={<Button label={existing ? 'Save changes' : 'Start taking control'} disabled={title.trim().length < 2} onPress={save} />}>
      <TopBar title={existing ? 'Edit habit' : 'A habit to change'} />
      {!existing && (
        <>
          <Txt v="bodyM" color={colors.textSecondary}>What would you like to change? These are common examples — you decide what matters for you.</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {PRESETS.map((p) => <PresetTile key={p.id} title={p.title} on={preset === p.id} onPress={() => pick(p.id)} />)}
            <PresetTile title="Something else" on={!preset} onPress={() => pick(undefined)} />
          </View>
        </>
      )}

      <SectionHeader title="Name it" />
      <Field value={title} onChangeText={setTitle} placeholder="e.g. Scrolling in bed" />

      <SectionHeader title="Your goal" />
      <Tray>
        <Option on={goal === 'reduce'} onPress={() => setGoal('reduce')} label="Reduce it" sub="Set a daily limit" />
        <Option on={goal === 'stop'} onPress={() => setGoal('stop')} label="Stop it" sub="Count days free" />
      </Tray>
      {goal === 'reduce' && (
        <View style={{ gap: 8 }}>
          <Txt v="bodyS" color={colors.textSecondary}>Your limit. A day counts as “in control” when you stay within it.</Txt>
          <Field value={limit} onChangeText={setLimit} placeholder="e.g. 30 minutes a day" />
        </View>
      )}
      {note && (
        <Txt v="bodyS" color={colors.textSecondary} style={{ padding: 12, borderRadius: radius.lg, backgroundColor: colors.glassCard }}>{note}</Txt>
      )}

      <SectionHeader title="Why it matters to you" />
      <Field value={why} onChangeText={setWhy} placeholder="Optional. Read it again when an urge comes." multiline />

      <SectionHeader title="What you’ll do instead" />
      <Txt v="bodyS" color={colors.textSecondary}>Pick a few replacement actions. ASCEND suggests the ones that work best for you over time.</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {options.map((o) => {
          const on = reps.includes(o);
          return <ToggleChip key={o} label={o} on={on} onPress={() => setReps(on ? reps.filter((x) => x !== o) : [...reps, o])} />;
        })}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 16, paddingRight: 6, minHeight: 52, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
        <TextInput maxFontSizeMultiplier={1.3} value={custom} onChangeText={setCustom} placeholder="Add your own" placeholderTextColor={colors.textTertiary} accessibilityLabel="Add your own replacement action"
          onSubmitEditing={addCustom} returnKeyType="done" style={[type.bodyM, { flex: 1, minWidth: 0, color: colors.textPrimary, paddingVertical: 12 }]} />
        <Pressable accessibilityRole="button" accessibilityLabel="Add" disabled={!custom.trim()} onPress={addCustom}
          style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: custom.trim() ? colors.accent : colors.bgElevated }}>
          <Icon name="plus" size={18} color={custom.trim() ? colors.textOnAccent : colors.textTertiary} />
        </Pressable>
      </View>
      <PrivacyNote text="Private by default. Nothing here is posted or shown on leaderboards." />
    </Screen>
  );
}

/** A preset as a tile. The chosen one fills white. */
function PresetTile({ title, on, onPress }: { title: string; on: boolean; onPress: () => void }) {
  return (
    <PressScale onPress={() => { tap(); onPress(); }} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={title} scaleTo={0.96}
      style={{ flexBasis: '47%', flexGrow: 1, minWidth: 0, minHeight: 56, justifyContent: 'center', paddingVertical: 10, paddingHorizontal: 14, borderRadius: radius.lg,
        borderWidth: 1, borderColor: on ? colors.accent : colors.glassBorder, backgroundColor: on ? colors.accent : colors.glassCard }}>
      <Txt v="bodyS" numberOfLines={3} color={on ? colors.textOnAccent : colors.textPrimary} style={{ fontFamily: on ? fonts.semibold : fonts.medium }}>{title}</Txt>
    </PressScale>
  );
}

/** Multi-select chip with a tick when chosen. */
function ToggleChip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <PressScale onPress={() => { tap(); onPress(); }} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={label} scaleTo={0.95}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 38, paddingVertical: 8, paddingHorizontal: 14, borderRadius: radius.pill, maxWidth: '100%',
        borderWidth: 1, borderColor: on ? colors.accent : colors.glassBorder, backgroundColor: on ? colors.accent : colors.glassCard }}>
      {on && <Icon name="check" size={13} color={colors.textOnAccent} strokeWidth={2.6} />}
      <Txt v="bodyS" numberOfLines={1} color={on ? colors.textOnAccent : colors.textPrimary} style={{ flexShrink: 1, fontFamily: on ? fonts.semibold : fonts.medium }}>{label}</Txt>
    </PressScale>
  );
}
