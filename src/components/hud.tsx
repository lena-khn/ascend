import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useMemo } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { Crest, useCharacter } from '@/components/character';
import { Icon, type IconName } from '@/components/icon';
import { CheckButton } from '@/components/habits';
import { questMeta, useHabitCheck } from '@/components/habit-row';
import { Flicker, PressScale, XpFloat } from '@/components/motion';
import { ProgressBar } from '@/components/rpg';
import { useStarterMarks } from '@/components/starter';
import { PlayerPortrait } from '@/components/player-portrait';
import { Eyebrow, Row, tap, Txt } from '@/components/ui';
import { missionInfo } from '@/data/missions';
import { pathById } from '@/data/paths';
import { coachLine, freshMissions, type FreshMission } from '@/lib/coach';
import { addDays, dateKey, daysBetween } from '@/lib/dates';
import { MILESTONES, weekStart } from '@/lib/habits';
import type { NextStep } from '@/lib/next-step';
import { dayStats, useApp, type Habit } from '@/store/app';
import { colors, gutter, radius, tint } from '@/theme';
import { duration } from '@/theme/motion';

// The Home "HUD": who you are in the game (crest, level, rank, XP), the one thing to do next, and the
// closest finish line. Every number here is read from real progress; nothing is pre-filled.

const fmt = (n: number) => n.toLocaleString('en-US');

/**
 * The player's base: your character, lit like the welcome screen, with who you are (title, name),
 * where you are (level, rank, XP) and today's three numbers. The XP bar fills live, and the light
 * behind the character swells when you earn XP. Tap for the character screen.
 */
export function HeroCard({ streak, best }: { streak: number; best: number }) {
  const { lv, rk, frame, total, name, title, effect, auraColor, animation } = useCharacter();
  const { width, height } = useWindowDimensions();
  // Short phones: a shorter scene, so the next quest still shows above the tab bar.
  const short = height < 700;
  const panelH = short ? 196 : 292;
  const artH = Math.round(Math.min(width * (short ? 0.8 : 1.12), 440));

  // No frame: the character stands in the page itself, lit from behind, the way the welcome screen
  // has him. The text sits where the art has faded to black.
  return (
    <View style={{ gap: short ? 12 : 18 }}>
      <PressScale accessibilityRole="button" accessibilityLabel={`${name}, ${title}. Level ${lv.level}, ${rk.rank.name}. ${fmt(lv.toNext)} XP to level ${lv.level + 1}. Open your character.`}
        onPress={() => { tap(); router.push('/character'); }} scaleTo={0.99} style={{ height: panelH, marginHorizontal: -gutter, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', right: -artH * 0.1, top: -artH * 0.06 }}>
          <PlayerPortrait height={artH} pulseOn={total} fadeLeft base={colors.bgBase} aura={Math.max(0.5, effect)} auraColor={auraColor} motion={animation} />
        </View>
        <LinearGradient pointerEvents="none" colors={[colors.bgBase, 'rgba(0,0,0,0.82)', 'rgba(0,0,0,0)']} locations={[0, 0.4, 0.7]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
        {/* The scene ends in black, never on a hard edge where the panel clips the art. */}
        <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', colors.bgBase]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 72 }} />

        <View style={{ flex: 1, paddingHorizontal: gutter, paddingTop: 8, paddingBottom: 4, justifyContent: 'space-between' }}>
          <View style={{ gap: short ? 6 : 10, maxWidth: '60%' }}>
            <Eyebrow text={title} />
            <Txt v="displayL" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{name}</Txt>
            <Row gap={8}>
              <Crest stage={rk.index} size={22} frame={frame} />
              <Txt v="bodyM" color={colors.textSecondary} numberOfLines={1} style={{ flexShrink: 1 }}>{rk.rank.name}</Txt>
            </Row>
          </View>
          <View style={{ gap: 10, maxWidth: '64%' }}>
            <Row gap={6} style={{ alignItems: 'baseline' }}>
              <Txt v="hudS" color={colors.steel} style={{ letterSpacing: 1.6 }}>LEVEL</Txt>
              <Txt v="hudL" style={{ marginTop: -4 }}>{lv.level}</Txt>
            </Row>
            <ProgressBar progress={lv.progress} height={3} level={lv.level} glintOn={total} />
            <Txt v="caption" color={colors.textTertiary} numberOfLines={1} style={{ fontVariant: ['tabular-nums'] }}>{fmt(lv.intoLevel)} / {fmt(lv.levelSize)} XP · {fmt(lv.toNext)} to level {lv.level + 1}</Txt>
          </View>
        </View>
      </PressScale>

      {/* The week at a glance: Monday to Sunday, one ring per day, then the two numbers that matter. */}
      <WeekStrip streak={streak} best={best} />
    </View>
  );
}

/**
 * The one recommended action: the next guided quest with when, how long, how hard and what it pays.
 * The white button opens the guided mission; the ring records it as done straight from Home (the same
 * check as the habit list, with its pop and XP). Once ticked, the panel holds the done state for a
 * moment (Home decides how long) before the next quest takes its place.
 */
export function QuestPanel({ habit, easy, onStart, onChecked }: { habit: Habit; easy?: boolean; onStart: () => void; onChecked?: (done: boolean) => void }) {
  const c = useHabitCheck(habit);
  const info = habit.mission ? missionInfo(habit.mission) : null;
  const title = habit.useShort && info ? info.short.title : habit.title;
  return (
    <Animated.View entering={FadeIn.duration(duration.slow)} style={{ gap: 16, padding: 18, borderRadius: radius.xxl, backgroundColor: colors.bgSurface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong }}>
      <Row between gap={12} style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
          <Eyebrow text={c.done ? 'Quest complete' : easy ? 'Easy restart' : 'Next quest'} />
          <Txt v="headingL" numberOfLines={2} color={c.done ? colors.textSecondary : colors.textPrimary}>{title}</Txt>
          <Row gap={8} style={{ flexWrap: 'wrap', rowGap: 2 }}>
            <Txt v="bodyS" color={colors.textTertiary} numberOfLines={1}>{questMeta(habit)}</Txt>
            {!c.done && c.reward > 0 && <Txt v="bodyS" color={colors.steel} style={{ fontVariant: ['tabular-nums'] }}>+{c.reward} XP</Txt>}
          </Row>
        </View>
        <View style={{ position: 'relative', marginTop: 2 }}>
          <CheckButton done={c.done} doneAt={c.log?.loggedAt} color={colors.steel} disabled={!c.done && !c.canRecord}
            label={c.done ? `Undo ${title}` : `Mark ${title} done${c.reward ? `, earns ${c.reward} XP` : ''}`}
            onPress={() => { const was = c.done; c.onCheck(); onChecked?.(!was); }} />
          <XpFloat fire={c.done} at={c.log?.loggedAt} amount={c.log?.xp ?? 0} color={colors.steel} />
        </View>
      </Row>
      {!c.done && (
        <PressScale accessibilityRole="button" accessibilityLabel={`Start ${title}, guided`} onPress={() => { tap(); onStart(); }}
          style={{ height: 52, borderRadius: radius.pill, backgroundColor: colors.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Icon name="play" size={14} color={colors.textOnAccent} filled />
          <Txt v="bodyMStrong" color={colors.textOnAccent}>Start quest</Txt>
        </PressScale>
      )}
    </Animated.View>
  );
}

/**
 * The end of the day, remembered well (peak-end): what you did, one personal line from the coach, and,
 * only in the daytime, up to two optional short missions from your own paths for anyone who wants more.
 * Rest stays the headline: the extras are small, clearly optional and never touch a streak.
 */
export function DayComplete({ xpToday, streak, count }: { xpToday: number; streak: number; count: number }) {
  const s = useApp();
  const coach = useMemo(() => coachLine(s), [s.xp, s.habits, s.workouts, s.prefs.tone]); // eslint-disable-line react-hooks/exhaustive-deps
  const fresh = useMemo(() => freshMissions(s), [s.xp, s.habits, s.tasks, s.profile]); // eslint-disable-line react-hooks/exhaustive-deps
  const take = (m: FreshMission) => {
    tap();
    s.addTask({ title: m.title, priority: 'low', note: `Optional extra from your ${pathById(m.path).name} path.` });
    s.acceptMission(m.title);
  };
  return (
    <Animated.View entering={FadeIn.duration(duration.slow)} style={{ gap: 6, paddingVertical: 6 }}>
      <Eyebrow text="Day complete" />
      <Txt v="headingL">Everything done. Rest well.</Txt>
      <Txt v="bodyS" color={colors.textSecondary} numberOfLines={2}>{count} done · +{xpToday} XP{streak > 0 ? ` · ${streak}-day streak` : ''}</Txt>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 8, paddingLeft: 12, borderLeftWidth: 2, borderColor: colors.steel }}>
        <Txt v="bodyM" color={colors.textPrimary} style={{ flex: 1 }}>{coach.line}</Txt>
      </View>
      {fresh.length > 0 && (
        <View style={{ gap: 8, marginTop: 12 }}>
          <Txt v="caption" color={colors.textTertiary}>Want a little more? Optional — your day already counts.</Txt>
          {fresh.map((m) => (
            <PressScale key={m.key} accessibilityRole="button" accessibilityLabel={`Add optional mission: ${m.title}, ${m.minutes} minutes, ${pathById(m.path).name}`} onPress={() => take(m)} scaleTo={0.985}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 14, borderRadius: radius.lg, backgroundColor: colors.bgSurface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong }}>
              <Icon name={pathById(m.path).icon} size={16} color={colors.steel} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt v="bodyMStrong" numberOfLines={1}>{m.title}</Txt>
                <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{m.minutes} min · {pathById(m.path).name}</Txt>
              </View>
              <Icon name="plus" size={16} color={colors.textSecondary} />
            </PressScale>
          ))}
        </View>
      )}
    </Animated.View>
  );
}

type Milestone = { key: string; title: string; left: string; progress: number; href: string; icon: IconName };

/**
 * The closest real finish line (goal-gradient): next level, next streak milestone, next first-mark or
 * next rank — whichever you're nearest to. One line, one bar.
 */
export function NextMilestone({ streak }: { streak: number }) {
  const { lv, rk } = useCharacter();
  const marks = useStarterMarks();
  const options: Milestone[] = [
    { key: 'level', title: `Level ${lv.level + 1}`, left: `${fmt(lv.toNext)} XP to go`, progress: lv.progress, href: '/xp', icon: 'bolt' },
  ];
  const nextStreak = MILESTONES.find((m) => m > streak);
  if (streak > 0 && nextStreak) options.push({ key: 'streak', title: `${nextStreak}-day streak`, left: `${nextStreak - streak} day${nextStreak - streak === 1 ? '' : 's'} to go`, progress: streak / nextStreak, href: '/stats', icon: 'flame' });
  const mark = marks.find((m) => !m.earned && m.progress > 0 && m.progress < 1);
  if (mark) options.push({ key: 'mark', title: mark.name, left: mark.hint, progress: mark.progress, href: '/achievements', icon: 'star' });
  if (rk.next && rk.progress > 0) {
    // Name the one requirement that's furthest behind, in plain words.
    const [xpReq, achReq, streakReq] = rk.requirements;
    const gap = (r?: { have: number; need: number }) => (r ? r.need - r.have : 0);
    const behind = [...rk.requirements].sort((a, b) => a.have / a.need - b.have / b.need)[0];
    const left = !behind || gap(behind) <= 0 ? 'Almost there'
      : behind === xpReq ? `${fmt(gap(xpReq))} XP to go`
        : behind === achReq ? `${gap(achReq)} more achievement${gap(achReq) === 1 ? '' : 's'}`
          : behind === streakReq ? `Best streak ${streakReq.need} days` : 'Almost there';
    options.push({ key: 'rank', title: `${rk.next.name} rank`, left, progress: rk.progress, href: '/rank', icon: 'crown' });
  }
  const m = options.filter((o) => o.progress < 1).sort((a, b) => b.progress - a.progress)[0];
  if (!m) return null;
  return (
    <PressScale accessibilityRole="button" accessibilityLabel={`Next milestone: ${m.title}. ${m.left}.`} onPress={() => { tap(); router.push(m.href as never); }} scaleTo={0.985}
      style={{ gap: 8, paddingVertical: 4 }}>
      <Row between gap={12} style={{ alignItems: 'baseline' }}>
        <Txt v="bodyS" color={colors.textTertiary} numberOfLines={1} style={{ flexShrink: 1 }}>Next · <Txt v="bodyMStrong" color={colors.textPrimary}>{m.title}</Txt></Txt>
        <Txt v="caption" color={colors.textSecondary} numberOfLines={1} style={{ flexShrink: 1, textAlign: 'right' }}>{m.left}</Txt>
      </Row>
      <ProgressBar progress={m.progress} height={3} />
    </PressScale>
  );
}

/** Shown once, above the first quest, until the very first check-in: what to tap and what happens. */
export function FirstQuestHint() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: radius.lg, backgroundColor: colors.accentSoft, borderWidth: 1, borderColor: tint(colors.steel, 0.4) }}>
      <Icon name="sparkles" size={16} color={colors.accentLight} />
      <Txt v="bodyS" style={{ flex: 1 }}>Done it? Tap the circle on the right. You’ll see your XP land and earn your first mark.</Txt>
    </View>
  );
}

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/**
 * This week, Monday to Sunday: one ring per day from the real record. A white disc with a tick is a
 * day where everything planned was done (or recovered), a steel arc shows how much of a day got done,
 * a faint ring is a missed day, a dot a rest or paused day; days to come are dim. Underneath: the
 * week's consistency and the streak. Tap for streaks and the calendar.
 */
export function WeekStrip({ streak, best }: { streak: number; best: number }) {
  const s = useApp();
  const short = useWindowDimensions().height < 700;
  const today = dateKey();
  const start = weekStart(today);
  const days = DAY_LETTERS.map((letter, i) => {
    const d = addDays(start, i);
    return { d, letter, future: d > today, ...dayStats(s, d) };
  });
  const sofar = days.filter((x) => !x.future);
  const planned = sofar.reduce((a, x) => a + x.planned, 0);
  const done = sofar.reduce((a, x) => a + x.done, 0);
  const pct = planned ? Math.round((done / planned) * 100) : 0;
  // A player whose first planned day is today has no week to score yet.
  const fresh = !sofar.some((x) => x.d < today && x.planned > 0) && done === 0;
  const label = `This week: ${planned && !fresh ? `${pct}% done` : 'your week starts today'}. ${streak ? `${streak}-day streak` : best ? `No active streak, best ${best} days` : 'No streak yet'}. Open streaks and calendar.`;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => { tap(); router.push('/stats' as never); }}
      style={({ pressed }) => ({ gap: short ? 8 : 12, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong, paddingTop: 14, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {days.map((x) => <DayRing key={x.d} size={short ? 26 : 32} letter={x.letter} today={x.d === today} future={x.future} planned={x.planned} done={x.done} paused={!!x.paused} />)}
      </View>
      <Row between gap={12}>
        <Txt v="caption" color={colors.textSecondary} numberOfLines={1} style={{ flexShrink: 1, fontVariant: ['tabular-nums'] }}>
          {planned && !fresh ? <><Txt v="caption" color={colors.textPrimary}>{pct}%</Txt> this week</> : 'Your week starts today'}
        </Txt>
        <Row gap={5} style={{ flexShrink: 1 }}>
          <Flicker on={streak > 0}><Icon name="flame" size={12} color={streak > 0 ? colors.steel : colors.textTertiary} filled={streak > 0} /></Flicker>
          <Txt v="caption" color={colors.textSecondary} numberOfLines={1} style={{ fontVariant: ['tabular-nums'] }}>
            {streak > 0 ? <><Txt v="caption" color={colors.textPrimary}>{streak}-day</Txt> streak{best > streak ? ` · best ${best}` : ''}</> : best > 0 ? `No active streak · best ${best}` : 'No streak yet'}
          </Txt>
        </Row>
      </Row>
    </Pressable>
  );
}

function DayRing({ size, letter, today, future, planned, done, paused }: { size: number; letter: string; today: boolean; future: boolean; planned: number; done: number; paused: boolean }) {
  const r = (size - 3) / 2;
  const len = 2 * Math.PI * r;
  const full = planned > 0 && done >= planned;
  const part = planned > 0 && done > 0 && !full ? done / planned : 0;
  const rest = !future && (paused || planned === 0);
  const ring = today ? 'rgba(255,255,255,0.55)' : future ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.2)';
  return (
    <View style={{ alignItems: 'center', gap: size < 30 ? 4 : 6, width: 36 }}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        {full ? (
          <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="check" size={Math.round(size * 0.46)} color={colors.textOnAccent} strokeWidth={3} />
          </View>
        ) : (
          <Svg width={size} height={size}>
            <Circle cx={size / 2} cy={size / 2} r={r} stroke={ring} strokeWidth={1.5} fill="none" strokeDasharray={rest ? '2 4' : undefined} />
            {part > 0 && <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.steel} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeDasharray={`${len * part} ${len}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />}
          </Svg>
        )}
      </View>
      <Txt v="caption" allowFontScaling={false} color={today ? colors.textPrimary : colors.textTertiary} style={{ fontSize: 11, lineHeight: 13, fontWeight: today ? '700' : '500' }}>{letter}</Txt>
    </View>
  );
}

/**
 * One rule-based recommendation from the player's real data (src/lib/next-step.ts). Not an AI coach:
 * none exists yet, so it is labelled plainly as the next step.
 */
export function NextStepLine({ step }: { step: NextStep }) {
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 12, borderLeftWidth: 2, borderColor: colors.steel }}>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Txt v="hudS" color={colors.textTertiary} style={{ letterSpacing: 1.6, fontSize: 10 }}>NEXT STEP</Txt>
        <Txt v="bodyM" color={colors.textPrimary}>{step.line}</Txt>
      </View>
      {step.href && <Icon name="chevR" size={14} color={colors.textTertiary} />}
    </View>
  );
  if (!step.href) return <View accessible accessibilityLabel={`Next step: ${step.line}`}>{body}</View>;
  return (
    <PressScale accessibilityRole="button" accessibilityLabel={`Next step: ${step.line}`} onPress={() => { tap(); router.push(step.href as never); }} scaleTo={0.985} style={{ minHeight: 44, justifyContent: 'center' }}>
      {body}
    </PressScale>
  );
}

/** "Today", how much of it is done (a hairline that fills) and the XP it has paid so far. */
export function TodayHeader({ done, total, xpToday }: { done: number; total: number; xpToday: number }) {
  return (
    <View style={{ gap: 10 }}>
      <Row between gap={12} style={{ alignItems: 'baseline' }}>
        <Txt v="headingM">Today</Txt>
        <Row gap={10} style={{ alignItems: 'baseline', flexShrink: 1 }}>
          {total > 0 && <Txt v="bodyS" color={colors.textSecondary} style={{ fontVariant: ['tabular-nums'] }}>{done} of {total} done</Txt>}
          {xpToday > 0 && (
            <Pressable accessibilityRole="button" accessibilityLabel={`${xpToday} XP today. Open XP history.`} hitSlop={10} onPress={() => { tap(); router.push('/xp' as never); }}>
              <Txt v="bodyS" color={colors.steel} style={{ fontVariant: ['tabular-nums'] }}>+{xpToday} XP</Txt>
            </Pressable>
          )}
        </Row>
      </Row>
      {total > 0 && <ProgressBar progress={done / total} height={2} />}
    </View>
  );
}

/**
 * What you're working toward: the active goal with the nearest deadline (its milestones and days left)
 * and the closest game milestone (level, streak, first mark or rank). Tap through to the goal.
 */
export function WorkingToward({ streak }: { streak: number }) {
  const goals = useApp((x) => x.goals);
  const hasHabits = useApp((x) => x.habits.length > 0);
  const today = dateKey();
  const goal = useMemo(() => goals.filter((g) => !g.completedAt).sort((a, b) => a.deadline.localeCompare(b.deadline))[0], [goals]);
  const ms = goal?.milestones ?? [];
  const doneMs = ms.filter((m) => m.done).length;
  const nextMs = ms.find((m) => !m.done);
  const left = goal ? daysBetween(today, goal.deadline) : 0;
  const when = !goal ? '' : left > 1 ? `${left} days left` : left === 1 ? 'Due tomorrow' : left === 0 ? 'Due today' : 'Past its date';
  return (
    <View style={{ gap: 14 }}>
      <Row between>
        <Txt v="hudS" color={colors.textSecondary} style={{ letterSpacing: 1.4 }}>WORKING TOWARD</Txt>
        {goals.length > 0 && (
          <Pressable accessibilityRole="link" hitSlop={10} onPress={() => { tap(); router.push('/goals' as never); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <Txt v="bodyS" color={colors.textSecondary}>All goals</Txt>
            <Icon name="chevR" size={13} color={colors.textTertiary} />
          </Pressable>
        )}
      </Row>
      {goal ? (
        <PressScale accessibilityRole="button" accessibilityLabel={`Goal: ${goal.title}. ${ms.length ? `${doneMs} of ${ms.length} milestones.` : ''} ${when}.${nextMs ? ` Next: ${nextMs.title}.` : ''}`}
          onPress={() => { tap(); router.push(`/goal/${goal.id}` as never); }} scaleTo={0.985} style={{ gap: 8 }}>
          <Row between gap={12} style={{ alignItems: 'baseline' }}>
            <Row gap={8} style={{ flexShrink: 1 }}>
              <Icon name="target" size={14} color={colors.textSecondary} />
              <Txt v="bodyMStrong" numberOfLines={1} style={{ flexShrink: 1 }}>{goal.title}</Txt>
            </Row>
            <Txt v="caption" color={colors.textSecondary} numberOfLines={1} style={{ flexShrink: 0, fontVariant: ['tabular-nums'] }}>{ms.length ? `${doneMs}/${ms.length}` : ''}{ms.length && when ? ' · ' : ''}{when}</Txt>
          </Row>
          {ms.length > 0 && <ProgressBar progress={doneMs / ms.length} height={3} />}
          {nextMs && <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>Next: {nextMs.title}</Txt>}
        </PressScale>
      ) : hasHabits ? (
        <Pressable accessibilityRole="button" onPress={() => { tap(); router.push('/goal/new' as never); }} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, opacity: pressed ? 0.6 : 1 })}>
          <Icon name="target" size={14} color={colors.textSecondary} />
          <Txt v="bodyM" color={colors.textSecondary} style={{ flex: 1 }}>Set a goal your habits build toward</Txt>
          <Icon name="chevR" size={14} color={colors.textTertiary} />
        </Pressable>
      ) : null}
      <NextMilestone streak={streak} />
    </View>
  );
}
