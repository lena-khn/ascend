import { router } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { Pressable, View } from 'react-native';

import { BreakToday } from '@/components/break';
import { currentPriorities, dailyItems } from '@/components/daily';
import { GroupTitle, groupHabits, HabitRow } from '@/components/habit-row';
import { Icon } from '@/components/icon';
import { DayComplete, FirstQuestHint, HeroCard, NextMilestone, NextMission } from '@/components/hud';
import { Appear } from '@/components/motion';
import { QuitHomeCard } from '@/components/quit';
import { StarterMarks } from '@/components/starter';
import { Button, IconButton, Row, Screen, success, tap, Txt } from '@/components/ui';
import { missionInfo } from '@/data/missions';
import { missedRun, todaysMissions } from '@/lib/adapt';
import { dateKey, daysBetween, greeting } from '@/lib/dates';
import { planDoneThisWeek, planWeek } from '@/lib/plan-setup';
import { habitXpNow, recoverableDay, streak, useApp, xpOn } from '@/store/app';
import { colors, radius } from '@/theme';

const DIFF = { easy: 'Easy', medium: 'Medium', hard: 'Hard' } as const;

/**
 * Home: today, and nothing else.
 *   1. who/when (greeting, date, notifications),
 *   2. you as a character: crest, level, rank and a live XP bar; streak, done today, XP today,
 *   3. one next action (the recommended quest), or "Day complete" when everything is done,
 *      then the closest milestone (level, streak, first mark or rank),
 *   4. every habit scheduled today, each completed (or undone) with one tap,
 *   5. today's to-dos, and a check-in only when one is due,
 *   6. habits to break: today's check-in, quit timer, urge button (private).
 * Goals, plan and tools live in Journey; statistics (and the year wheel) in Progress / Streaks.
 */
export default function Home() {
  const s = useApp();
  const today = dateKey();
  const paused = s.paused.includes(today);
  const g = groupHabits(s, today);
  const plan = paused ? { main: [], more: [], comeback: null } : todaysMissions(s);
  const next = plan.main.find((h) => !s.completions[h.id]?.includes(today) && h.mission);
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

  const info = next ? missionInfo(next.mission) : undefined;
  const nextMinutes = next ? (next.useShort ? info?.short.minutes ?? 5 : next.minutes ?? 10) : 0;

  return (
    <Screen tabs>
      {/* 1. Greeting */}
      <Appear index={0}>
        <Row between gap={12} style={{ alignItems: 'flex-start' }}>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Txt v="bodyS" color={colors.textTertiary} numberOfLines={1}>{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</Txt>
            <Txt v="displayM" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8}>{greeting()}, {s.profile.name || 'friend'}</Txt>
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

      {/* 2. You, as a character: crest, level, rank, live XP bar; streak, today and XP today. */}
      <Appear index={1}>
        <HeroCard streak={cur} best={best} done={doneCount} scheduled={scheduled} xpToday={xpOn(s, today)} />
      </Appear>

      {/* 3. One obvious next action: the recommended quest, or the day's ending when all is done. */}
      {next ? (
        <Appear index={2}>
          <NextMission title={next.useShort && info ? info.short.title : next.title} minutes={nextMinutes} xp={habitXpNow(s, next)}
            difficulty={DIFF[next.difficulty]} easy={!!plan.comeback} onStart={() => router.push(`/mission/${next.id}` as never)} />
        </Appear>
      ) : !paused && scheduled > 0 && doneCount === scheduled && g.weekly.length === 0 ? (
        <Appear index={2}><DayComplete xpToday={xpOn(s, today)} streak={cur} count={doneCount} /></Appear>
      ) : null}

      {/* The closest finish line (level, streak, first mark or rank). */}
      <Appear index={3}><NextMilestone streak={cur} /></Appear>
      {(focus.length > 0 || planLine) && (
        <Txt v="bodyS" color={colors.textTertiary} numberOfLines={2} style={{ marginTop: -6, paddingHorizontal: 4 }}>{[focus.length ? `Focus: ${focus.join(' · ')}` : null, planLine].filter(Boolean).join('  ·  ')}</Txt>
      )}

      {/* 4. Today's habits: the whole list, one tap each */}
      <Appear index={4}>
        <View style={{ gap: 8 }}>
          <Row between>
            <Txt v="headingM">Today’s habits</Txt>
            <Pressable accessibilityRole="link" hitSlop={8} onPress={() => { tap(); router.push('/journey?s=habits' as never); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
              <Txt v="bodyS" color={colors.textSecondary}>All habits</Txt>
              <Icon name="chevR" size={13} color={colors.textTertiary} />
            </Pressable>
          </Row>
          {s.habits.length === 0 ? (
            <View style={{ alignItems: 'center', gap: 10, paddingVertical: 20, paddingHorizontal: 16, borderRadius: radius.xxl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
              <Txt v="headingM" center>Start with one habit</Txt>
              <Txt v="bodyM" color={colors.textSecondary} center>Pick something small you can do every day. Tap the circle each time you do it.</Txt>
              <Button label="Add a habit" icon="plus" onPress={() => router.push('/habit/new')} style={{ alignSelf: 'stretch' }} />
              {!s.plan && <Button label="Or create a plan for me" kind="ghost" onPress={() => router.push({ pathname: '/plan-setup', params: { mode: 'create' } } as never)} style={{ alignSelf: 'stretch' }} />}
            </View>
          ) : paused ? (
            <View style={{ gap: 10 }}>
              <Txt v="bodyM" color={colors.textSecondary}>You paused today. Nothing counts as missed and your streak is safe.</Txt>
              <Button label="Resume today" kind="secondary" onPress={() => { tap(); s.resume(); }} />
            </View>
          ) : (
            <>
              {firstEver && g.open.length > 0 && <FirstQuestHint />}
              {g.open.map((h) => <HabitRow key={h.id} habit={h} />)}
              {g.weekly.length > 0 && <GroupTitle title="Any day this week" count={g.weekly.length} />}
              {g.weekly.map((h) => <HabitRow key={h.id} habit={h} />)}
              {g.open.length === 0 && g.weekly.length === 0 && g.done.length === 0 && (
                <Txt v="bodyM" color={colors.textSecondary}>Nothing scheduled today. Rest counts too.</Txt>
              )}
              {g.done.length > 0 && <GroupTitle title="Done" count={g.done.length} hint="Tap ✓ again to undo" />}
              {g.done.map((h) => <HabitRow key={h.id} habit={h} subtle />)}
              <Pressable accessibilityRole="button" onPress={() => { tap(); router.push('/habit/new'); }} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44 }}>
                <Icon name="plus" size={15} color={colors.textSecondary} /><Txt v="bodyS" color={colors.textSecondary}>Add a habit</Txt>
              </Pressable>
            </>
          )}
        </View>
      </Appear>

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

      {missed && !plan.comeback && (
        <Pressable onPress={() => router.push(`/recover?date=${missed}`)} style={{ alignSelf: 'center', paddingVertical: 6 }}>
          <Txt v="bodyS" color={colors.accentLight}>Missed yesterday? 5-minute comeback →</Txt>
        </Pressable>
      )}
    </Screen>
  );
}
