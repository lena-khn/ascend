import { router } from 'expo-router';
import { memo } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Icon, type IconName } from '@/components/icon';
import { ProgressBar } from '@/components/rpg';
import { Row, tap, Txt } from '@/components/ui';
import { ACHIEVEMENTS, STARTER_ACHIEVEMENTS } from '@/data/content';
import { levelFromXp } from '@/lib/xp';
import { streak, totalXp, useApp } from '@/store/app';
import { colors, radius, tint } from '@/theme';

type StarterId = (typeof STARTER_ACHIEVEMENTS)[number];
const ICONS: Record<StarterId, IconName> = {
  'first-habit': 'plus', 'first-step': 'check', 'full-day': 'trophy', 'three-days': 'flame', 'week-strong': 'shield', 'first-level': 'bolt',
};
/** Each mark gets its own soft metal so the set reads as a collection, not six grey stars. */
const TONES: Record<StarterId, string> = {
  'first-habit': '#9CC28E', 'first-step': '#7FB8CC', 'full-day': '#D6B56A', 'three-days': '#D9A07A', 'week-strong': '#A69CD6', 'first-level': '#FFFFFF',
};

export type StarterMark = { id: StarterId; name: string; detail: string; earned: boolean; at?: number; progress: number; hint: string };

/** The starter marks with real progress only: nothing is pre-filled, nothing is awarded here. */
export function useStarterMarks(): StarterMark[] {
  const achievements = useApp((s) => s.achievements);
  const completions = useApp((s) => s.completions);
  const habits = useApp((s) => s.habits);
  const cur = useApp((s) => streak(s));
  const xp = useApp((s) => totalXp(s));
  const checkIns = Object.values(completions).reduce((a, l) => a + l.length, 0);
  const lv = levelFromXp(xp);
  return STARTER_ACHIEVEMENTS.map((id) => {
    const def = ACHIEVEMENTS.find((a) => a.id === id)!;
    const earned = !!achievements[id];
    let progress = 0;
    let hint = def.detail;
    if (id === 'first-habit') { hint = habits.length ? 'Create one of your own in Habits' : 'Create a habit in Habits'; }
    if (id === 'first-step') { progress = checkIns > 0 ? 1 : 0; hint = 'Check off any mission'; }
    if (id === 'full-day') { hint = 'Finish everything planned for one day'; }
    if (id === 'three-days') { progress = Math.min(1, cur / 3); hint = `${Math.min(cur, 3)} of 3 days`; }
    if (id === 'week-strong') { progress = Math.min(1, cur / 7); hint = `${Math.min(cur, 7)} of 7 days`; }
    if (id === 'first-level') { progress = lv.level >= 2 ? 1 : lv.progress; hint = lv.level >= 2 ? 'Level 2 reached' : `${lv.toNext} XP to level 2`; }
    // Progress can be full before the mark is awarded (it is checked on your next check-in).
    if (!earned && progress >= 1 && id !== 'first-step') hint = 'Unlocks with your next check-in';
    return { id, name: def.name, detail: def.detail, earned, at: achievements[id], progress: earned ? 1 : progress, hint: earned ? def.detail : hint };
  });
}

/** A medal: a faceted hexagon, lit when earned, an outline with a lock when not. */
export const Medal = memo(function Medal({ id, earned, size = 52 }: { id: StarterId; earned: boolean; size?: number }) {
  const c = TONES[id];
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox="0 0 52 52" style={{ position: 'absolute' }}>
        <Path d="M26 2 47 14v24L26 50 5 38V14z" fill={earned ? tint(c, 0.2) : colors.bgElevated} stroke={earned ? c : colors.borderStrong} strokeWidth={1.6} strokeDasharray={earned ? undefined : '3 3'} />
        {earned && <Path d="M26 8 41.5 17v18L26 44 10.5 35V17z" fill="none" stroke={tint(c, 0.5)} strokeWidth={1} />}
      </Svg>
      <Icon name={earned ? ICONS[id] : 'lock'} size={size * 0.36} color={earned ? c : colors.textTertiary} strokeWidth={earned ? 2.2 : 1.8} />
    </View>
  );
});

/**
 * "Your first marks": the beginner achievements as goals to unlock. Shown on Profile, Journey and
 * Achievements. `compact` shows the next one to earn plus the row of medals.
 */
export function StarterMarks({ compact }: { compact?: boolean }) {
  const marks = useStarterMarks();
  const got = marks.filter((m) => m.earned).length;
  const next = marks.find((m) => !m.earned);
  if (compact && !next) return null; // all earned: Journey stays clean
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`First marks: ${got} of ${marks.length} earned. Open achievements`} onPress={() => { tap(); router.push('/achievements'); }}
      style={({ pressed }) => ({ gap: 14, padding: 16, borderRadius: radius.xxl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder, opacity: pressed ? 0.85 : 1 })}>
      <Row between>
        <View style={{ flexShrink: 1 }}>
          <Txt v="hudS" color={colors.textSecondary}>YOUR FIRST MARKS</Txt>
          <Txt v="headingS" numberOfLines={1}>{got === marks.length ? 'All six earned' : got === 0 ? 'Start your journey' : `${got} of ${marks.length} earned`}</Txt>
        </View>
        <Icon name="chevR" size={16} color={colors.textTertiary} />
      </Row>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {marks.map((m) => (
          <View key={m.id} style={{ flex: 1, alignItems: 'center' }} accessibilityLabel={`${m.name}: ${m.earned ? 'earned' : m.hint}`}>
            <Medal id={m.id} earned={m.earned} size={compact ? 40 : 46} />
          </View>
        ))}
      </View>
      {next && (
        <View style={{ gap: 8, paddingTop: 2 }}>
          <View style={{ gap: 2 }}>
            <Txt v="bodyMStrong" numberOfLines={1}>Next: {next.name}</Txt>
            <Txt v="caption" color={colors.textTertiary} numberOfLines={2}>{next.hint}</Txt>
          </View>
          <ProgressBar progress={next.progress} height={5} color={TONES[next.id]} />
        </View>
      )}
      {!compact && (
        <View style={{ gap: 10 }}>
          {marks.map((m) => (
            <Row key={m.id} gap={12}>
              <Medal id={m.id} earned={m.earned} size={34} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt v="bodyMStrong" numberOfLines={1} color={m.earned ? colors.textPrimary : colors.textSecondary}>{m.name}</Txt>
                <Txt v="caption" numberOfLines={1} color={colors.textTertiary}>{m.earned && m.at ? `Earned ${new Date(m.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : m.hint}</Txt>
              </View>
              {m.earned && <Icon name="check" size={14} color={TONES[m.id]} strokeWidth={2.6} />}
            </Row>
          ))}
        </View>
      )}
    </Pressable>
  );
}

/** For the unlock toast: which starter mark comes next after this one, if any. */
export function nextStarterAfter(id: string, achievements: Record<string, number>) {
  if (!(STARTER_ACHIEVEMENTS as readonly string[]).includes(id)) return null;
  const nid = STARTER_ACHIEVEMENTS.find((x) => x !== id && !achievements[x]);
  return nid ? ACHIEVEMENTS.find((a) => a.id === nid) ?? null : null;
}

export { TONES as STARTER_TONES, type StarterId };
