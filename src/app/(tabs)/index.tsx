import { router } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { Pressable, View } from 'react-native';

import { Crest } from '@/components/character';
import { Falcon } from '@/components/companion';
import { DailyCard } from '@/components/daily';
import { NextMissionCard } from '@/components/mission-card';
import { Icon } from '@/components/icon';
import { Button, IconButton, Row, Screen, tap, Txt } from '@/components/ui';
import { missedRun, todaysMissions } from '@/lib/adapt';
import { falconSays } from '@/lib/companion';
import { dateKey, daysBetween, greeting } from '@/lib/dates';
import { levelFromXp } from '@/lib/xp';
import { isDone, rankOf, recoverableDay, streak, totalXp, useApp, xpOn } from '@/store/app';
import { colors, radius } from '@/theme';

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

  return (
    <Screen tabs>
      {/* Header */}
      <Row between style={{ alignItems: 'flex-start' }}>
        <View style={{ gap: 2 }}>
          <Txt v="bodyS" color={colors.textTertiary}>{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</Txt>
          <Txt v="displayM">{greeting()}, {s.profile.name || 'friend'}</Txt>
        </View>
        <View>
          <IconButton icon="bell" label={unread ? `Notifications, ${unread} unread` : 'Notifications'} onPress={() => router.push('/notifications')} />
          {unread > 0 && (
            <View pointerEvents="none" style={{ position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.bgBase }}>
              <Txt v="caption" color={colors.textOnAccent} style={{ fontSize: 10, lineHeight: 12 }}>{unread > 9 ? '9+' : unread}</Txt>
            </View>
          )}
        </View>
      </Row>

      {/* Summary: streak first, then today, then level — one card */}
      <View style={{ borderRadius: radius.xxl, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderSubtle, overflow: 'hidden' }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${cur}-day streak. Open streaks`} onPress={() => { tap(); router.push('/stats' as never); }}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, opacity: pressed ? 0.8 : 1 })}>
          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: cur > 0 ? colors.accent : colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="flame" size={26} color={cur > 0 ? colors.textOnAccent : colors.textTertiary} filled={cur > 0} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Row gap={6} style={{ alignItems: 'baseline' }}>
              <Txt v="hudL">{cur}</Txt>
              <Txt v="bodyM" color={colors.textSecondary}>day streak</Txt>
            </Row>
            <Txt v="bodyS" color={colors.textTertiary}>{best > cur ? `Best ${best}` : cur > 0 ? 'Your best yet' : 'Complete a habit to start one'}{nextM ? ` · ${nextM - cur} to ${nextM} days` : ''}</Txt>
          </View>
          <Icon name="chevR" size={16} color={colors.textTertiary} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Today: ${done} of ${missions.length} done`} onPress={() => { tap(); router.push('/habits'); }}
          style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 8, borderTopWidth: 1, borderColor: colors.borderSubtle }}>
          <Row between><Txt v="bodyMStrong">Today</Txt><Txt v="bodyS" color={colors.textSecondary}>{missions.length ? `${done} of ${missions.length} done` : 'Rest day'}</Txt></Row>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.bgRaised, overflow: 'hidden' }}>
            <View style={{ width: `${missions.length ? (done / missions.length) * 100 : 0}%`, height: 6, backgroundColor: colors.accent }} />
          </View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Level ${lv.level}, ${rk.rank.name}`} onPress={() => { tap(); router.push('/character'); }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderColor: colors.borderSubtle }}>
          <Crest stage={rk.index} size={28} />
          <Txt v="bodyS" style={{ flex: 1 }}>Level {lv.level} · {rk.rank.name}</Txt>
          <Txt v="bodyS" color={colors.textSecondary}>+{xpOn(s, today)} XP today · {lv.toNext} to next</Txt>
        </Pressable>
      </View>

      {/* Coach note: one line, no speech bubble */}
      <Row gap={10}>
        <Falcon mood={say.mood} size={32} />
        <Txt v="bodyM" color={colors.textSecondary} style={{ flex: 1 }}>{say.line}</Txt>
      </Row>

      {/* The one big next mission */}
      {next ? (
        <NextMissionCard habit={next} index={missions.indexOf(next)} total={missions.length} />
      ) : missions.length > 0 ? (
        <View style={{ alignItems: 'center', gap: 10, paddingVertical: 18, borderRadius: radius.xxl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
          <Icon name="check" size={32} color={colors.accentLight} />
          <Txt v="headingL" center>All done for today</Txt>
          <Txt v="bodyM" color={colors.textSecondary} center>{missions.length} of {missions.length} missions done. Rest up.</Txt>
        </View>
      ) : (
        <View style={{ alignItems: 'center', gap: 10, paddingVertical: 18, borderRadius: radius.xxl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
          <Txt v="headingM" center>{s.plan ? 'Rest day' : 'Let’s build your journey'}</Txt>
          <Txt v="bodyM" color={colors.textSecondary} center>{s.plan ? 'Nothing planned today. Recovery is part of the game.' : 'Answer a few questions and your falcon plans the path.'}</Txt>
          {!s.plan && <Button label="Start" onPress={() => router.push('/about')} style={{ alignSelf: 'stretch', marginHorizontal: 16 }} />}
        </View>
      )}

      {/* Promise, daily check-in and this week's focus */}
      <DailyCard />

      <Button label="Continue journey" kind="secondary" icon="target" onPress={() => router.push('/journey' as never)} />

      {/* One gentle extra, only when it matters */}
      {missed && !plan.comeback && (
        <Pressable onPress={() => router.push(`/recover?date=${missed}`)} style={{ alignSelf: 'center', paddingVertical: 6 }}>
          <Txt v="bodyS" color={colors.accentLight}>Missed yesterday? A 5-minute comeback keeps your streak →</Txt>
        </Pressable>
      )}
    </Screen>
  );
}
