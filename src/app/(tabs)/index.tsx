import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { Pressable, View } from 'react-native';

import { Crest } from '@/components/character';
import { Companion } from '@/components/companion';
import { Icon } from '@/components/icon';
import { ProgressBar } from '@/components/rpg';
import { Button, IconButton, Row, Screen, tap, Txt } from '@/components/ui';
import { missionInfo } from '@/data/missions';
import { pathById, pathOfHabit } from '@/data/paths';
import { missedRun, todaysMissions } from '@/lib/adapt';
import { falconSays } from '@/lib/companion';
import { dateKey, daysBetween, greeting } from '@/lib/dates';
import { levelFromXp, XP } from '@/lib/xp';
import { isDone, rankOf, recoverableDay, streak, totalXp, useApp, xpOn } from '@/store/app';
import { colors, fonts, pathColors, radius, tint } from '@/theme';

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
  const path = next ? pathById(pathOfHabit(next)) : null;
  const accent = path ? pathColors[path.id] : colors.accent;
  const info = next ? missionInfo(next.mission) : null;
  const missed = recoverableDay(s);

  return (
    <Screen tabs>
      {/* Greeting */}
      <Row between>
        <View>
          <Txt v="bodyS" color={colors.textSecondary}>{greeting()},</Txt>
          <Txt v="headingL">{s.profile.name || 'friend'}</Txt>
        </View>
        <Row gap={8}>
          <View accessibilityLabel={`${streak(s)}-day streak`} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 36, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
            <Icon name="flame" size={16} color={colors.accentLight} /><Txt v="bodyMStrong">{streak(s)}</Txt>
          </View>
          <IconButton icon="bell" label="Notifications" onPress={() => router.push('/notifications')} />
        </Row>
      </Row>

      {/* The falcon */}
      <Companion line={say.line} mood={say.mood} />

      {/* Character and level */}
      <Pressable accessibilityRole="button" accessibilityLabel={`Level ${lv.level}, ${rk.rank.name}`} onPress={() => { tap(); router.push('/character'); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Crest stage={rk.index} size={44} />
        <View style={{ flex: 1, gap: 6 }}>
          <Row between><Txt v="bodyMStrong">Level {lv.level} · {rk.rank.name}</Txt><Txt v="bodyS" color={colors.accentLight}>+{xpOn(s, today)} XP today</Txt></Row>
          <ProgressBar progress={lv.progress} height={8} />
        </View>
      </Pressable>

      {/* Today's journey: one dot per mission */}
      {missions.length > 0 && (
        <View style={{ gap: 8 }}>
          <Row between><Txt v="headingS">Today’s journey</Txt><Txt v="bodyS" color={colors.textSecondary}>{done} of {missions.length}</Txt></Row>
          <Row gap={6}>
            {missions.map((h) => {
              const ok = isDone(s, h.id, today);
              const c = pathColors[pathOfHabit(h)];
              return <View key={h.id} style={{ flex: 1, height: 10, borderRadius: 5, backgroundColor: ok ? c : h === next ? tint(c, 0.35) : colors.bgRaised }} />;
            })}
          </Row>
        </View>
      )}

      {/* The one big next mission */}
      {next ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Next mission: ${next.title}`} onPress={() => { tap(); router.push(`/mission/${next.id}` as never); }}
          style={({ pressed }) => [{ borderRadius: radius.xxl, overflow: 'hidden', borderWidth: 1.5, borderColor: accent, transform: [{ scale: pressed ? 0.99 : 1 }] }]}>
          <LinearGradient colors={[tint(accent, 0.28), colors.heroMid, colors.bgBase]} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={{ padding: 18, gap: 14 }}>
            <Row between>
              <Txt v="hudS" color={accent}>{path!.mission.toUpperCase()}</Txt>
              <Txt v="hudS" color={colors.textSecondary}>{next.useShort ? info?.short.minutes ?? 5 : next.minutes ?? 10} MIN · +{XP.habit[next.difficulty]} XP</Txt>
            </Row>
            <View style={{ alignItems: 'center', paddingVertical: 6 }}>
              <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: tint(accent, 0.2), borderWidth: 2, borderColor: accent, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={next.icon} size={44} color={accent} />
              </View>
            </View>
            <Txt v="poster" center>{(next.useShort && info ? info.short.title : next.title).toUpperCase()}</Txt>
            {info && <Txt v="bodyM" color={colors.textSecondary} center numberOfLines={2}>{info.why}</Txt>}
            <View style={{ height: 54, borderRadius: radius.pill, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
              <Txt v="bodyMStrong" color={colors.textOnAccent} style={{ fontFamily: fonts.bold, letterSpacing: 0.8 }}>START MISSION</Txt>
            </View>
          </LinearGradient>
        </Pressable>
      ) : missions.length > 0 ? (
        <View style={{ alignItems: 'center', gap: 10, paddingVertical: 18, borderRadius: radius.xxl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
          <Icon name="check" size={32} color={colors.accentLight} />
          <Txt v="poster" center>JOURNEY COMPLETE</Txt>
          <Txt v="bodyM" color={colors.textSecondary} center>All {missions.length} missions done. Come back tomorrow for the next step.</Txt>
        </View>
      ) : (
        <View style={{ alignItems: 'center', gap: 10, paddingVertical: 18, borderRadius: radius.xxl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
          <Txt v="headingM" center>{s.plan ? 'Rest day' : 'Let’s build your journey'}</Txt>
          <Txt v="bodyM" color={colors.textSecondary} center>{s.plan ? 'Nothing planned today. Recovery is part of the game.' : 'Answer a few questions and your falcon plans the path.'}</Txt>
          {!s.plan && <Button label="Start" onPress={() => router.push('/about')} style={{ alignSelf: 'stretch', marginHorizontal: 16 }} />}
        </View>
      )}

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
