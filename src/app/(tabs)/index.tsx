import { router } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { BreakToday } from '@/components/break';
import { Crest } from '@/components/character';
import { currentPriorities, dailyItems } from '@/components/daily';
import { GroupTitle, groupHabits, HabitRow } from '@/components/habit-row';
import { Icon } from '@/components/icon';
import { Appear, Flicker, PressScale } from '@/components/motion';
import { QuitHomeCard } from '@/components/quit';
import { ProgressBar } from '@/components/rpg';
import { YearRing } from '@/components/year-ring';
import { Button, IconButton, Row, Screen, success, tap, Txt } from '@/components/ui';
import { missionInfo } from '@/data/missions';
import { missedRun, todaysMissions } from '@/lib/adapt';
import { dateKey, daysBetween, greeting } from '@/lib/dates';
import { planDoneThisWeek, planWeek } from '@/lib/plan-setup';
import { levelFromXp } from '@/lib/xp';
import { useYear } from '@/lib/year';
import { rankOf, recoverableDay, streak, totalXp, useApp, xpOn } from '@/store/app';
import { colors, gutter, radius } from '@/theme';

/**
 * Home: today, and nothing else.
 *   1. who/when (greeting, date, notifications),
 *   2. the streak wheel, then today's progress, level and XP, in one card,
 *   3. the next recommended mission with a Start button,
 *   4. every habit scheduled today, each completed (or undone) with one tap,
 *   5. today's to-dos, and a check-in only when one is due,
 *   6. habits to break: today's check-in, quit timer, urge button (private).
 * Goals, plan and tools live in Journey; statistics in Progress.
 */
export default function Home() {
  const s = useApp();
  const today = dateKey();
  const total = totalXp(s);
  const lv = levelFromXp(total);
  const rk = rankOf(s);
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
  const nextM = [3, 7, 14, 21, 30, 60, 90, 180, 365].find((m) => m > cur);
  const year = useYear(3);
  // Compact enough that today's habits stay close; big enough to turn with one thumb.
  const { width } = useWindowDimensions();
  const ringSize = Math.max(200, Math.min(width - gutter * 2 - 40, 260));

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

      {/* 2. Today at a glance: the streak wheel (your year, today at the top, swipe to look back),
             then today's progress and level. One card. */}
      <Appear index={1}>
        <View style={{ borderRadius: radius.xxl, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderSubtle, overflow: 'hidden' }}>
          <View style={{ paddingTop: 14, paddingBottom: 10, paddingHorizontal: 12, gap: 4 }}>
            <Row between style={{ paddingHorizontal: 4 }}>
              <Row gap={8} style={{ flexShrink: 1 }}>
                <Flicker on={cur > 0}><Icon name="flame" size={16} color={cur > 0 ? colors.textPrimary : colors.textTertiary} filled={cur > 0} /></Flicker>
                <Txt v="bodyMStrong" numberOfLines={1} style={{ flexShrink: 1 }}>{cur === 0 ? 'Start your streak' : `${cur}-day streak`}{best > cur ? ` · best ${best}` : ''}</Txt>
              </Row>
              <PressScale accessibilityRole="button" accessibilityLabel="Open streaks and calendar" onPress={() => { tap(); router.push('/stats' as never); }} hitSlop={8} scaleTo={0.95} dimTo={0.7}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 28, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: colors.bgElevated }}>
                <Txt v="caption" color={colors.textSecondary} numberOfLines={1}>{nextM ? `${nextM - cur} to ${nextM}` : 'Streaks'}</Txt>
                <Icon name="chevR" size={12} color={colors.textTertiary} />
              </PressScale>
            </Row>
            <YearRing days={year.days} current={cur} upcoming={year.upcoming} size={ringSize} />
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={`Today ${doneCount} of ${scheduled} done. Level ${lv.level}. Open progress.`} onPress={() => { tap(); router.push('/progress' as never); }}
            style={({ pressed }) => ({ gap: 10, paddingHorizontal: 16, paddingVertical: 14, borderTopWidth: 1, borderColor: colors.borderSubtle, backgroundColor: pressed ? colors.bgElevated : 'transparent' })}>
            <Row between>
              <Txt v="headingS">{paused ? 'Paused today' : scheduled === 0 ? 'Rest day' : doneCount === scheduled ? 'All done today' : `${doneCount} of ${scheduled} done today`}</Txt>
              <Txt v="bodyS" color={colors.textSecondary}>+{xpOn(s, today)} XP today</Txt>
            </Row>
            <ProgressBar progress={scheduled ? doneCount / scheduled : 0} height={8} color={colors.accent} />
            <Row gap={10}>
              <Crest stage={rk.index} size={26} />
              <Txt v="bodyS" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>Level {lv.level} · {rk.rank.name}</Txt>
              <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{lv.toNext.toLocaleString('en-US')} XP to level {lv.level + 1}</Txt>
            </Row>
            <ProgressBar progress={lv.progress} height={3} />
            {focus.length > 0 && <Txt v="bodyS" color={colors.textSecondary} numberOfLines={2}>This week’s focus: {focus.join(' · ')}</Txt>}
            {planLine && <Txt v="bodyS" color={colors.textSecondary} numberOfLines={1}>{planLine}</Txt>}
          </Pressable>
        </View>
      </Appear>

      {/* 3. The next recommended mission */}
      {next && (
        <Appear index={2}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.xxl, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderStrong }}>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Txt v="caption" color={colors.textTertiary}>{plan.comeback ? 'Easy restart' : 'Next mission'}</Txt>
              <Txt v="headingM" numberOfLines={2}>{next.useShort && info ? info.short.title : next.title}</Txt>
              <Txt v="bodyS" color={colors.textSecondary} numberOfLines={1}>{nextMinutes} min · guided</Txt>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`Start ${next.title}`} onPress={() => { tap(); router.push(`/mission/${next.id}` as never); }}
              style={({ pressed }) => ({ height: 48, paddingHorizontal: 22, borderRadius: radius.pill, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1 })}>
              <Txt v="bodyMStrong" color={colors.textOnAccent}>Start</Txt>
            </Pressable>
          </View>
        </Appear>
      )}

      {/* 4. Today's habits: the whole list, one tap each */}
      <Appear index={3}>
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
              {g.open.map((h) => <HabitRow key={h.id} habit={h} />)}
              {g.weekly.length > 0 && <GroupTitle title="Any day this week" count={g.weekly.length} />}
              {g.weekly.map((h) => <HabitRow key={h.id} habit={h} />)}
              {g.open.length === 0 && g.weekly.length === 0 && g.done.length > 0 && (
                <Txt v="bodyM" color={colors.textSecondary}>Everything’s done. Great day.</Txt>
              )}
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

      {/* 5. To-dos and check-ins, only when there are some */}
      {(tasks.length > 0 || due.length > 0) && (
        <Appear index={4}>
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
      <Appear index={5}><BreakToday quitCard={s.quit.timers.some((t) => !t.archivedAt) ? <QuitHomeCard /> : undefined} /></Appear>

      {missed && !plan.comeback && (
        <Pressable onPress={() => router.push(`/recover?date=${missed}`)} style={{ alignSelf: 'center', paddingVertical: 6 }}>
          <Txt v="bodyS" color={colors.accentLight}>Missed yesterday? 5-minute comeback →</Txt>
        </Pressable>
      )}
    </Screen>
  );
}
