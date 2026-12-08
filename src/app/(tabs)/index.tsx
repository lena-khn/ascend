import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BreakToday } from '@/components/break';
import { currentPriorities, dailyItems } from '@/components/daily';
import { GroupTitle, groupHabits, HabitRow } from '@/components/habit-row';
import { Icon } from '@/components/icon';
import { DayComplete, FirstQuestHint, HeroCard, NextStepLine, QuestPanel, TodayHeader, WorkingToward } from '@/components/hud';
import { Appear } from '@/components/motion';
import { QuitHomeCard } from '@/components/quit';
import { StarterMarks } from '@/components/starter';
import { Button, IconButton, Row, Screen, success, tap, Txt } from '@/components/ui';
import { missedRun, todaysMissions } from '@/lib/adapt';
import { dateKey, daysBetween, greeting } from '@/lib/dates';
import { nextStep } from '@/lib/next-step';
import { planDoneThisWeek, planWeek } from '@/lib/plan-setup';
import { habitXpNow, recoverableDay, streak, totalXp, useApp, xpOn } from '@/store/app';
import { colors, radius } from '@/theme';

/** How long a quest ticked on the panel stays there, done, before the next one takes its place. */
const HOLD_MS = 1400;

/**
 * Home: where you stand and what to do now, readable in a glance, then everything else.
 *   1. who/when (date, greeting, notifications),
 *   2. you as a character: name, rank, level and a live XP bar, then this week as seven rings
 *      (consistency %) and the streak,
 *   3. the next step: one rule-based line from your real data (never an invented fact),
 *   4. Today: done of total and XP today; the next guided quest with the only white button (or the
 *      day's ending when all is done), then the other quests (time, length, difficulty, XP), then
 *      habits, each one tap; finished ones at the end,
 *   5. what you're working toward: the nearest goal and the closest milestone,
 *   6. to-dos and check-ins when there are some, the starter path for new players, habits to break.
 * Quick add (habit, to-do, goal, break) is the + in the tab bar. Plan, tools and statistics live in
 * Journey and Progress.
 */
export default function Home() {
  const s = useApp();
  const today = dateKey();
  const paused = s.paused.includes(today);
  const g = groupHabits(s, today);
  const plan = paused ? { main: [], more: [], comeback: null } : todaysMissions(s);
  const scheduled = g.open.length + g.done.filter((h) => !h.freq || h.freq !== 'weekly').length;
  const doneCount = g.done.filter((h) => h.freq !== 'weekly').length;
  const cur = streak(s);
  const unread = s.inbox.filter((n) => !n.read).length;
  const tasks = s.tasks.filter((t) => t.date === today && !t.movedTo).sort((a, b) => Number(a.done) - Number(b.done) || (a.time ?? '99').localeCompare(b.time ?? '99'));
  const due = dailyItems(s).filter((x) => !x.done);
  const missed = recoverableDay(s);
  const focus = currentPriorities(s.reviews); // set in the weekly review
  // The active development plan: its missions are already in today's habits; this shows where you are in it.
  const pw = planWeek(s.plan, today);
  const planLine = s.plan?.status === 'paused' ? 'Your plan is paused' : pw && s.plan?.weeklyTarget ? `Plan week ${pw.week} of ${pw.of} · ${planDoneThisWeek(s, today)} of ${s.plan.weeklyTarget} missions this week` : null;
  const best = Math.max(s.bestStreak, cur);
  // Never checked anything off yet: show what to tap. First three weeks / until all six marks: the starter path.
  const firstEver = Object.values(s.completions).every((l) => l.length === 0);
  const newPlayer = Object.keys(s.achievements).length < 6 && (!s.profile.joinedAt || daysBetween(dateKey(new Date(s.profile.joinedAt)), today) < 21);

  // Comeback Mode switches on by itself after 3+ missed days, and off after three days back.
  const run = useMemo(() => missedRun(s), [s]);
  const { comebackStart, startComeback, endComeback, openDay } = s;
  useEffect(() => {
    if (!comebackStart && run >= 3) startComeback(today);
    if (comebackStart && daysBetween(comebackStart, today) >= 3) endComeback();
  }, [run, comebackStart, today, startComeback, endComeback]);
  useEffect(() => { openDay(today, plan.main.length); }, [openDay, today, plan.main.length]);

  // Quests are today's guided missions that fit the day (todaysMissions); every other habit is a plain
  // one-tap habit. The first open quest is featured on the panel and not repeated in the list.
  const questIds = new Set(plan.main.filter((h) => h.mission).map((h) => h.id));
  const openMission = (h: { id: string; mission?: string }) => !!h.mission && !s.completions[h.id]?.includes(today);
  // The core quests first; once they're done, the next one of the extras.
  const next = plan.main.find(openMission) ?? plan.more.find(openMission);
  // A quest ticked on the panel stays there, done, for a moment: the tick, the XP and the character's
  // light get their beat before the next quest slides in.
  const [hold, setHold] = useState<string | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (holdTimer.current) clearTimeout(holdTimer.current); }, []);
  const held = hold ? s.habits.find((h) => h.id === hold) : undefined;
  const featured = held ?? next;
  const onPanelCheck = (id: string) => (nowDone: boolean) => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    if (!nowDone) { setHold(null); return; }
    setHold(id);
    holdTimer.current = setTimeout(() => setHold(null), HOLD_MS);
  };
  const quests = g.open.filter((h) => questIds.has(h.id) && h.id !== featured?.id);
  // Missions past what fits today (todaysMissions caps the day at 3–5) stay available, set apart.
  const extra = g.open.filter((h) => h.mission && !questIds.has(h.id) && h.id !== featured?.id);
  const habitsOpen = g.open.filter((h) => !h.mission);
  const doneList = g.done.filter((h) => h.id !== featured?.id);
  const allDone = !paused && scheduled > 0 && doneCount === scheduled && g.weekly.length === 0;
  // On a finished day the list of ticks steps back behind one line.
  const [showDone, setShowDone] = useState(false);
  const doneOpen = !allDone || showDone;

  const step = nextStep({
    total: totalXp(s), streak: cur, comeback: plan.comeback, missed, today, doneToday: doneCount, paused, firstEver,
    open: [...(next ? [next] : []), ...g.open.filter((h) => h.id !== next?.id)],
    nextXp: next ? habitXpNow(s, next) : 0,
  });

  return (
    <Screen tabs>
      {/* 1. Greeting */}
      <Appear index={0}>
        <Row between gap={12} style={{ alignItems: 'flex-start' }}>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Txt v="bodyS" color={colors.textTertiary} numberOfLines={1}>{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</Txt>
            <Txt v="displayM" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8}>{greeting()}</Txt>
          </View>
          <View style={{ flexShrink: 0, marginTop: 2 }}>
            <IconButton icon="bell" label={unread ? `Notifications, ${unread} unread` : 'Notifications'} onPress={() => router.push('/notifications')} />
            {unread > 0 && (
              <View pointerEvents="none" style={{ position: 'absolute', top: -3, right: -3, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.bgBase }}>
                <Txt v="caption" allowFontScaling={false} color={colors.textOnAccent} style={{ fontSize: 10, lineHeight: 12 }}>{unread > 9 ? '9+' : unread}</Txt>
              </View>
            )}
          </View>
        </Row>
      </Appear>

      {/* 2. You, as a character: name, rank, level and live XP; this week and the streak. */}
      <Appear index={1}>
        <HeroCard streak={cur} best={best} />
      </Appear>

      {/* 3. One recommendation from real data, only when a rule applies. */}
      {step && (!allDone || step.key === 'recover') && <Appear index={2}><NextStepLine step={step} /></Appear>}

      {/* 4. Today: the next quest, the other quests, then habits. */}
      <Appear index={3}>
        <View style={{ gap: 14 }}>
          {s.habits.length > 0 && !paused && <TodayHeader done={doneCount} total={scheduled} xpToday={xpOn(s, today)} />}
          {s.habits.length === 0 ? (
            <View style={{ alignItems: 'center', gap: 10, paddingVertical: 20, paddingHorizontal: 16, borderRadius: radius.xxl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
              <Txt v="headingM" center>Start with one habit</Txt>
              <Txt v="bodyM" color={colors.textSecondary} center>Pick something small you can do every day. Tap the circle each time you do it.</Txt>
              <Button label="Add a habit" icon="plus" onPress={() => router.push('/habit/new')} style={{ alignSelf: 'stretch' }} />
              {!s.plan && <Button label="Or create a plan for me" kind="ghost" onPress={() => router.push({ pathname: '/plan-setup', params: { mode: 'create' } } as never)} style={{ alignSelf: 'stretch' }} />}
            </View>
          ) : paused ? (
            <View style={{ gap: 10 }}>
              <Txt v="headingM">Today</Txt>
              <Txt v="bodyM" color={colors.textSecondary}>You paused today. Nothing counts as missed and your streak is safe.</Txt>
              <Button label="Resume today" kind="secondary" onPress={() => { tap(); s.resume(); }} />
            </View>
          ) : (
            <>
              {featured ? (
                <QuestPanel key={featured.id} habit={featured} easy={!!plan.comeback} onStart={() => router.push(`/mission/${featured.id}` as never)} onChecked={onPanelCheck(featured.id)} />
              ) : allDone ? (
                <DayComplete xpToday={xpOn(s, today)} streak={cur} count={doneCount} />
              ) : null}
              {(focus.length > 0 || planLine) && (
                <Txt v="bodyS" color={colors.textTertiary} numberOfLines={2} style={{ paddingHorizontal: 4 }}>{[focus.length ? `Focus: ${focus.join(' · ')}` : null, planLine].filter(Boolean).join('  ·  ')}</Txt>
              )}
              <View>
                {firstEver && g.open.length > 0 && <FirstQuestHint />}
                {quests.length > 0 && <GroupTitle title="Quests" count={quests.length} />}
                {quests.map((h) => <HabitRow key={h.id} habit={h} quest />)}
                {extra.length > 0 && <GroupTitle title="If you have time" count={extra.length} />}
                {extra.map((h) => <HabitRow key={h.id} habit={h} quest />)}
                {habitsOpen.length > 0 && <GroupTitle title="Habits" count={habitsOpen.length} hint="One tap each" />}
                {habitsOpen.map((h) => <HabitRow key={h.id} habit={h} />)}
                {g.weekly.length > 0 && <GroupTitle title="Any day this week" count={g.weekly.length} />}
                {g.weekly.map((h) => <HabitRow key={h.id} habit={h} />)}
                {g.open.length === 0 && g.weekly.length === 0 && g.done.length === 0 && (
                  <Txt v="bodyM" color={colors.textSecondary}>Nothing scheduled today. Rest counts too.</Txt>
                )}
                {doneList.length > 0 && doneOpen && <GroupTitle title="Done" count={doneList.length} hint="Tap ✓ again to undo" />}
                {doneOpen && doneList.map((h) => <HabitRow key={h.id} habit={h} subtle />)}
                {doneList.length > 0 && !doneOpen && (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Show ${doneList.length} done today`} onPress={() => { tap(); setShowDone(true); }}
                    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong, opacity: pressed ? 0.6 : 1 })}>
                    <Icon name="check" size={14} color={colors.textSecondary} />
                    <Txt v="bodyM" color={colors.textSecondary} style={{ flex: 1 }}>{doneList.length} done today</Txt>
                    <Icon name="chevD" size={14} color={colors.textTertiary} />
                  </Pressable>
                )}
                <Row gap={4} style={{ justifyContent: 'space-between', marginTop: 4 }}>
                  <Pressable accessibilityRole="button" onPress={() => { tap(); router.push('/habit/new'); }} hitSlop={4} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 }}>
                    <Icon name="plus" size={15} color={colors.textSecondary} /><Txt v="bodyS" color={colors.textSecondary}>Add a habit</Txt>
                  </Pressable>
                  <Pressable accessibilityRole="link" hitSlop={4} onPress={() => { tap(); router.push('/journey?s=habits' as never); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 44 }}>
                    <Txt v="bodyS" color={colors.textSecondary}>All habits</Txt>
                    <Icon name="chevR" size={13} color={colors.textTertiary} />
                  </Pressable>
                </Row>
              </View>
            </>
          )}
        </View>
      </Appear>

      {/* 5. What you're working toward: the nearest goal and the closest milestone. */}
      {s.habits.length > 0 && <Appear index={4}><WorkingToward streak={cur} /></Appear>}

      {/* New players: the six first marks, as a short path with real progress only. */}
      {newPlayer && <Appear index={5}><StarterMarks compact /></Appear>}

      {/* 5. To-dos and check-ins, only when there are some */}
      {(tasks.length > 0 || due.length > 0) && (
        <Appear index={5}>
          <View style={{ gap: 8 }}>
            <Txt v="headingM">Also today</Txt>
            <View style={{ borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder, overflow: 'hidden' }}>
              {tasks.map((t, i) => (
                <Pressable key={t.id} accessibilityRole="button" accessibilityLabel={`To-do: ${t.title}${t.done ? ', done' : ''}`} onPress={() => { tap(); router.push(`/task/${t.id}` as never); }}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderColor: colors.borderSubtle, opacity: pressed ? 0.7 : 1 })}>
                  <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: t.done }} accessibilityLabel={t.done ? `${t.title} is done` : `Mark ${t.title} done`} hitSlop={10}
                    onPress={() => { if (t.done) { tap(); router.push(`/task/${t.id}` as never); return; } success(); s.toggleTask(t.id); }}
                    style={{ width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center', borderWidth: t.done ? 0 : 1.5, borderColor: colors.borderStrong, backgroundColor: t.done ? colors.accent : 'transparent' }}>
                    {t.done && <Icon name="check" size={15} color={colors.textOnAccent} strokeWidth={3} />}
                  </Pressable>
                  <Txt v="bodyM" numberOfLines={1} color={t.done ? colors.textTertiary : colors.textPrimary} style={{ flex: 1, minWidth: 0, textDecorationLine: t.done ? 'line-through' : 'none' }}>{t.title}</Txt>
                  <Txt v="caption" color={colors.textTertiary}>{t.time ?? 'To-do'}</Txt>
                </Pressable>
              ))}
              {due.map((it, i) => (
                <Pressable key={it.key} accessibilityRole="button" accessibilityLabel={it.title} onPress={() => { tap(); router.push(it.href as never); }}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 14, borderTopWidth: i || tasks.length ? 1 : 0, borderColor: colors.borderSubtle, opacity: pressed ? 0.7 : 1 })}>
                  <Icon name="message" size={18} color={colors.textSecondary} />
                  <Txt v="bodyM" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>{it.title}</Txt>
                  {it.meta && <Txt v="caption" color={colors.textTertiary}>{it.meta}</Txt>}
                  <Icon name="chevR" size={14} color={colors.textTertiary} />
                </Pressable>
              ))}
            </View>
          </View>
        </Appear>
      )}

      {/* 6. Habits to break: today's honest check-in, the quit timer and the urge button */}
      <Appear index={6}><BreakToday quitCard={s.quit.timers.some((t) => !t.archivedAt) ? <QuitHomeCard /> : undefined} /></Appear>

    </Screen>
  );
}
