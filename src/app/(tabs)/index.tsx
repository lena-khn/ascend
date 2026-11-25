import { router } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { BreakEntry } from '@/components/break';
import { Crest } from '@/components/character';
import { Falcon } from '@/components/companion';
import { DailyCard } from '@/components/daily';
import { GoalsCard, TodayList } from '@/components/home-lists';
import { NextMissionCard } from '@/components/mission-card';
import { Icon } from '@/components/icon';
import { Appear, Flicker, PressScale } from '@/components/motion';
import { QuitHomeCard } from '@/components/quit';
import { ProgressBar } from '@/components/rpg';
import { YearRing } from '@/components/year-ring';
import { Button, IconButton, Row, Screen, tap, Txt } from '@/components/ui';
import { missedRun, todaysMissions } from '@/lib/adapt';
import { falconSays } from '@/lib/companion';
import { dateKey, daysBetween, greeting } from '@/lib/dates';
import { levelFromXp } from '@/lib/xp';
import { useYear } from '@/lib/year';
import { isDone, rankOf, recoverableDay, streak, totalXp, useApp, xpOn } from '@/store/app';
import { colors, gutter, radius } from '@/theme';
import { easing } from '@/theme/motion';

/**
 * Home answers one question: what should I do next?
 * Greeting, the falcon, your level, today's journey and one big next mission. Nothing else.
 */
export default function Home() {
  const s = useApp();
  const today = dateKey();
  const total = totalXp(s);
  const lv = levelFromXp(total);
  const rk = rankOf(s);
  const plan = useMemo(() => (s.paused.includes(today) ? { main: [], more: [], comeback: null } : todaysMissions(s)), [s, today]);
  const missions = plan.main;
  const done = missions.filter((h) => isDone(s, h.id, today)).length;
  const next = missions.find((h) => !isDone(s, h.id, today));

  // Comeback Mode switches on by itself after 3+ missed days, and off after three days back.
  const run = useMemo(() => missedRun(s), [s]);
  const { comebackStart, startComeback, endComeback, openDay } = s;
  useEffect(() => {
    if (!comebackStart && run >= 3) startComeback(today);
    if (comebackStart && daysBetween(comebackStart, today) >= 3) endComeback();
  }, [run, comebackStart, today, startComeback, endComeback]);
  useEffect(() => { openDay(today, missions.length); }, [openDay, today, missions.length]);

  const tone = s.prefs.tone;
  const say = missions.length === 0 ? falconSays('rest', tone)
    : plan.comeback ? falconSays('comeback', tone)
      : !next ? falconSays('complete', tone)
        : done > 0 ? falconSays('progress', tone, done)
          : falconSays('start', tone);
  const missed = recoverableDay(s);
  const cur = streak(s);
  const best = Math.max(s.bestStreak, cur);
  const nextM = [3, 7, 14, 21, 30, 60, 90, 180, 365].find((m) => m > cur);
  const unread = s.inbox.filter((n) => !n.read).length;
  const year = useYear(3);
  // Compact enough that the next mission stays close; big enough to turn with one thumb.
  const { width } = useWindowDimensions();
  const ringSize = Math.max(200, Math.min(width - gutter * 2 - 40, 260));

  return (
    <Screen tabs>
      {/* Header */}
      <Appear index={0}>
      {/* The greeting takes the free width and wraps/shrinks; the bell keeps its fixed slot. */}
      <Row between gap={12} style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Txt v="bodyS" color={colors.textTertiary} numberOfLines={1}>{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</Txt>
          <Txt v="displayM" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontSize: 24, lineHeight: 30 }}>{greeting()}, {s.profile.name || 'friend'}</Txt>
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

      {/* Summary: streak first, then today, then level — one card */}
      <Appear index={1}>
      <View style={{ borderRadius: radius.xxl, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderSubtle, overflow: 'hidden' }}>
        {/* The streak wheel: your year at a glance, today at the top. Swipe to look back. */}
        <View style={{ paddingTop: 14, paddingBottom: 12, paddingHorizontal: 12, gap: 4 }}>
          <Row between style={{ paddingHorizontal: 4 }}>
            <Row gap={8} style={{ flexShrink: 1 }}>
              <Flicker on={cur > 0}><Icon name="flame" size={16} color={cur > 0 ? colors.textPrimary : colors.textTertiary} filled={cur > 0} /></Flicker>
              <Txt v="bodyMStrong" numberOfLines={1} style={{ flexShrink: 1 }}>{cur === 0 ? 'Start your streak' : best > cur ? `Best ${best} days` : 'Your best yet'}</Txt>
            </Row>
            <PressScale accessibilityRole="button" accessibilityLabel="Open streaks" onPress={() => { tap(); router.push('/stats' as never); }} hitSlop={8} scaleTo={0.95} dimTo={0.7}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 28, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: colors.bgElevated }}>
              <Txt v="caption" color={colors.textSecondary} numberOfLines={1}>{nextM ? `${nextM - cur} to ${nextM}` : 'Streaks'}</Txt>
              <Icon name="chevR" size={12} color={colors.textTertiary} />
            </PressScale>
          </Row>
          <YearRing days={year.days} current={cur} upcoming={year.upcoming} size={ringSize} />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`Today: ${done} of ${missions.length} done`} onPress={() => { tap(); router.push('/habits'); }}
          style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 8, borderTopWidth: 1, borderColor: colors.borderSubtle }}>
          <Row between><Txt v="bodyMStrong">Today</Txt><Txt v="bodyS" color={colors.textSecondary}>{missions.length ? `${done} of ${missions.length} done` : 'Rest day'}</Txt></Row>
          <ProgressBar progress={missions.length ? done / missions.length : 0} height={6} color={colors.accent} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Level ${lv.level}, ${rk.rank.name}`} onPress={() => { tap(); router.push('/character'); }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderColor: colors.borderSubtle }}>
          <Crest stage={rk.index} size={28} />
          <Txt v="bodyS" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>Level {lv.level} · {rk.rank.name}</Txt>
          <Txt v="bodyS" color={colors.textSecondary} numberOfLines={1} style={{ flexShrink: 1 }}>+{xpOn(s, today)} XP · {lv.toNext} to next</Txt>
        </Pressable>
      </View>
      </Appear>

      {/* Falcon note: one line, no speech bubble */}
      <Appear index={2}>
      <Row gap={10}>
        <Falcon mood={say.mood} size={32} />
        <Txt v="bodyM" color={colors.textSecondary} style={{ flex: 1 }}>{say.line}</Txt>
      </Row>
      </Appear>

      {/* The one big next mission */}
      <Appear index={3}>
      {next ? (
        <NextMissionCard habit={next} index={missions.indexOf(next)} total={missions.length} />
      ) : missions.length > 0 ? (
        <View style={{ alignItems: 'center', gap: 10, paddingVertical: 18, borderRadius: radius.xxl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
          <Animated.View entering={ZoomIn.duration(420).easing(easing.enter)}><Icon name="check" size={32} color={colors.accentLight} /></Animated.View>
          <Txt v="headingL" center>All done for today</Txt>
          <Txt v="bodyM" color={colors.textSecondary} center>{missions.length} of {missions.length} missions done. Rest up.</Txt>
        </View>
      ) : (
        <View style={{ alignItems: 'center', gap: 10, paddingVertical: 18, borderRadius: radius.xxl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
          <Txt v="headingM" center>{s.plan ? 'Rest day' : 'Let’s build your journey'}</Txt>
          <Txt v="bodyM" color={colors.textSecondary} center>{s.plan ? 'Rest day. Recovery counts.' : 'Answer 5 quick questions to get your plan.'}</Txt>
          {!s.plan && <Button label="Start" onPress={() => router.push('/about')} style={{ alignSelf: 'stretch', marginHorizontal: 16 }} />}
        </View>
      )}
      </Appear>

      {/* Every habit scheduled today and your goals, so nothing you add disappears */}
      <Appear index={4}><TodayList habits={[...plan.main, ...plan.more]} /></Appear>
      <Appear index={4}><GoalsCard /></Appear>

      {/* Promise, daily check-in and this week's focus */}
      <Appear index={4}><DailyCard /></Appear>

      {/* Build good habits, break bad ones: always one tap away */}
      {s.quit.timers.some((t) => !t.archivedAt) && <Appear index={5}><QuitHomeCard /></Appear>}
      <Appear index={5}><BreakEntry /></Appear>

      <Appear index={6}><Button label="Continue journey" kind="secondary" icon="target" onPress={() => router.push('/journey' as never)} /></Appear>

      {/* One gentle extra, only when it matters */}
      {missed && !plan.comeback && (
        <Pressable onPress={() => router.push(`/recover?date=${missed}`)} style={{ alignSelf: 'center', paddingVertical: 6 }}>
          <Txt v="bodyS" color={colors.accentLight}>Missed yesterday? 5-minute comeback →</Txt>
        </Pressable>
      )}
    </Screen>
  );
}
