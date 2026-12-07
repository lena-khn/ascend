import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, ZoomIn } from 'react-native-reanimated';

import { Companion, Falcon } from '@/components/companion';
import { Option, Tray } from '@/components/choice';
import { Icon } from '@/components/icon';
import { missionTarget } from '@/components/mission';
import { BigTimer, fmt, useTimer } from '@/components/timer';
import { Button, Card, Empty, Row, Screen, success, tap, Toggle, TopBar, Txt } from '@/components/ui';
import { lessonFor, missionInfo } from '@/data/missions';
import { pathById, pathOfHabit } from '@/data/paths';
import { todaysMissions } from '@/lib/adapt';
import { falconSays } from '@/lib/companion';
import { playSound } from '@/lib/sound';
import { track } from '@/lib/telemetry';
import { dateKey } from '@/lib/dates';
import { levelFromXp, XP } from '@/lib/xp';
import { isDone, totalXp, useApp } from '@/store/app';
import { colors, pathColors, radius, tint } from '@/theme';
import { duration, easing } from '@/theme/motion';

const DIFF = { easy: 'Easy', medium: 'Medium', hard: 'Hard' } as const;
type Stage = 'intro' | 'learn' | 'do' | 'celebrate';

/**
 * One mission as a small experience:
 * intro (what, why, done-when) → a 30-second lesson → doing it (timer and steps) → celebration
 * with XP, level progress and the next mission.
 */
export default function MissionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useApp();
  const h = s.habits.find((x) => x.id === id);
  const today = dateKey();
  const done = h ? isDone(s, h.id, today) : false;
  const [stage, setStage] = useState<Stage>('intro');
  const [card, setCard] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const [checked, setChecked] = useState<number[]>([]);
  const [adjust, setAdjust] = useState(false);
  const [gain, setGain] = useState<{ xp: number; before: number } | null>(null);
  const wasDone = useRef(done);
  const xpBefore = useRef(totalXp(s));
  const info = missionInfo(h?.mission);
  const lesson = lessonFor(h?.mission);
  const minutes = h ? (h.useShort && info ? info.short.minutes : h.minutes ?? 10) : 10;
  const timer = useTimer(minutes * 60, () => success());

  useEffect(() => { track('mission_open', { done: wasDone.current }); }, []);

  // Missions finished on their own screen (workout, reading, focus) celebrate on return.
  const total = totalXp(s);
  useEffect(() => {
    if (done && !wasDone.current) {
      wasDone.current = true;
      setGain({ xp: total - xpBefore.current, before: xpBefore.current });
      playSound('complete'); // a level-up adds its own sound from the celebration
      setStage('celebrate');
    }
  }, [done, total]);

  const nextUp = todaysMissions(s).main.find((x) => x.id !== id && !isDone(s, x.id, today));
  if (!h) return <Screen><TopBar /><Empty icon="target" title="Mission not found" body="It may have been removed from your plan." /></Screen>;

  const path = pathById(pathOfHabit(h));
  const color = pathColors[path.id];
  const target = h.useShort ? null : missionTarget(h);
  const title = h.useShort && info ? info.short.title : h.title;
  const level = h.level ?? 'beginner';
  const tone = s.prefs.tone;

  const begin = () => {
    s.acceptMission(title);
    if (target) { router.push(target as never); return; }
    setStage('do');
    timer.start();
  };
  const complete = () => { success(); timer.reset(); s.toggleHabit(h.id); s.dropToasts(); track('mission_complete', { level, short: !!h.useShort }); };

  // ---- Celebration ---------------------------------------------------------------------
  if (stage === 'celebrate' && gain) {
    const after = levelFromXp(gain.before + gain.xp);
    const before = levelFromXp(gain.before);
    const say = falconSays('done', tone, Math.floor(gain.before / 10));
    return (
      <Screen footer={nextUp ? <><Button label={`Next: ${nextUp.title}`} onPress={() => router.replace(`/mission/${nextUp.id}` as never)} /><Button label="Back home" kind="ghost" onPress={() => router.replace('/')} /></> : <Button label="Journey complete — back home" onPress={() => router.replace('/')} />}>
        <View style={{ alignItems: 'center', gap: 14, paddingTop: 40 }}>
          <Animated.View entering={ZoomIn.duration(duration.celebrate).easing(easing.enter)}>
            <View style={{ width: 128, height: 128, borderRadius: 64, backgroundColor: tint(color, 0.22), borderWidth: 3, borderColor: color, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="check" size={60} color={color} strokeWidth={3} />
            </View>
          </Animated.View>
          <Animated.View entering={FadeInDown.delay(200).duration(duration.slow)} style={{ alignItems: 'center', gap: 6 }}>
            <Txt v="hudS" color={color}>MISSION COMPLETE</Txt>
            <Txt v="poster" center>{title}</Txt>
            <Txt v="hudL" color={colors.accentLight}>{gain.xp > 0 ? `+${gain.xp} XP` : 'Daily XP cap reached'}</Txt>
          </Animated.View>
          <LevelBar from={before.progress} to={after.level > before.level ? 1 : after.progress} label={after.level > before.level ? `Level ${after.level} reached!` : `${after.toNext} XP to level ${after.level + 1}`} />
          <Animated.View entering={FadeIn.delay(600)} style={{ alignSelf: 'stretch' }}><Companion line={say.line} mood="proud" /></Animated.View>
          {nextUp && <Txt v="bodyS" color={colors.textSecondary}>Next on your journey: {nextUp.title}</Txt>}
        </View>
      </Screen>
    );
  }

  // ---- 30-second lesson -----------------------------------------------------------------
  if (stage === 'learn' && lesson) {
    const onQuiz = card >= lesson.cards.length;
    const q = lesson.quiz;
    const last = onQuiz || !q && card === lesson.cards.length - 1;
    const steps = lesson.cards.length + (q ? 1 : 0);
    return (
      <Screen footer={onQuiz ? <Button label={pick === null ? 'Choose an answer' : 'Start the mission'} disabled={pick === null} onPress={begin} />
        : <Button label={last ? 'Start the mission' : 'Next'} onPress={() => { if (last) begin(); else setCard(card + 1); }} />}>
        <TopBar title="Quick lesson" />
        <Row gap={6}>{Array.from({ length: steps }, (_, i) => <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= card ? color : colors.bgRaised }} />)}</Row>
        {!onQuiz ? (
          <Animated.View key={card} entering={FadeInDown.duration(duration.base)} style={{ gap: 20, paddingTop: 20 }}>
            <Falcon mood="happy" size={72} />
            <Txt v="displayM">{lesson.cards[card]}</Txt>
            <Row between>
              <Txt v="bodyS" color={colors.textTertiary}>{card + 1} of {lesson.cards.length}</Txt>
              <Pressable hitSlop={8} accessibilityRole="button" onPress={() => { tap(); begin(); }}><Txt v="bodyS" color={colors.textSecondary}>Skip</Txt></Pressable>
            </Row>
          </Animated.View>
        ) : q ? (
          <Animated.View entering={FadeInDown.duration(duration.base)} style={{ gap: 12, paddingTop: 12 }}>
            <Txt v="headingL">{q.q}</Txt>
            {q.options.map((o, i) => {
              const right = pick !== null && i === q.answer;
              const wrong = pick === i && i !== q.answer;
              return (
                <Pressable key={o} disabled={pick !== null} onPress={() => { tap(); setPick(i); if (i === q.answer) success(); }}
                  style={{ padding: 16, borderRadius: radius.lg, borderWidth: 2, borderBottomWidth: 4, borderColor: right ? color : wrong ? colors.danger : colors.glassBorder, backgroundColor: right ? tint(color, 0.16) : wrong ? tint(colors.danger, 0.12) : colors.glassCard }}>
                  <Txt v="bodyMStrong">{o}</Txt>
                </Pressable>
              );
            })}
            {pick !== null && <Companion line={pick === q.answer ? `Exactly! ${q.explain}` : `Not quite. ${q.explain}`} mood={pick === q.answer ? 'cheer' : 'calm'} size={64} />}
          </Animated.View>
        ) : null}
      </Screen>
    );
  }

  // ---- Doing it ----------------------------------------------------------------------------
  if (stage === 'do') {
    const steps = info?.steps ?? [];
    return (
      <Screen footer={<><Button label="I did it" onPress={complete} /><Button label="Stop" kind="ghost" onPress={() => { timer.reset(); setStage('intro'); }} /></>}>
        <TopBar title={title} />
        <BigTimer value={fmt(timer.left)} progress={timer.progress} label={timer.running ? 'IN PROGRESS' : 'PAUSED'} />
        {steps.length > 0 && (
          <Card style={{ gap: 10 }}>
            <Txt v="hudS" color={color}>STEPS</Txt>
            {steps.map((st, i) => {
              const ok = checked.includes(i);
              return (
                <Pressable key={st} onPress={() => { tap(); setChecked(ok ? checked.filter((x) => x !== i) : [...checked, i]); }} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
                  <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: ok ? color : colors.borderStrong, backgroundColor: ok ? color : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{ok && <Icon name="check" size={14} color={colors.bgBase} strokeWidth={3} />}</View>
                  <Txt v="bodyM" style={{ flex: 1, textDecorationLine: ok ? 'line-through' : 'none' }} color={ok ? colors.textTertiary : colors.textPrimary}>{st}</Txt>
                </Pressable>
              );
            })}
          </Card>
        )}
        {info && <Txt v="bodyS" color={colors.textSecondary} center>Done when: {info.done}</Txt>}
      </Screen>
    );
  }

  // ---- Intro -----------------------------------------------------------------------------------
  const intro = falconSays(lesson ? 'lesson' : 'start', tone, h.title.length);
  const footer = done ? (
    <Button label="Request a correction" kind="ghost" onPress={() => router.push(`/correct?kind=habit&id=${h.id}` as never)} />
  ) : (
    <><Button label="Start mission" onPress={() => (lesson ? setStage('learn') : begin())} />
      {!target && <Button label="Already done — mark complete" kind="ghost" onPress={complete} />}</>
  );
  return (
    <Screen footer={footer}>
      <TopBar title="" />
      <Row gap={14} style={{ alignItems: 'center' }}>
        <View style={{ width: 56, height: 56, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? color : tint(color, 0.14) }}>
          <Icon name={done ? 'check' : h.icon} size={26} color={done ? colors.bgBase : color} strokeWidth={done ? 3 : 2} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Txt v="bodyS" color={color}>{done ? 'Completed today' : path.mission}</Txt>
          <Txt v="displayM" numberOfLines={2}>{title}</Txt>
        </View>
      </Row>
      <Txt v="bodyM" color={colors.textSecondary}>{minutes} min · {DIFF[h.difficulty]} · +{XP.habit[h.difficulty]} XP</Txt>
      {!done && <Companion line={intro.line} mood={intro.mood} size={48} />}
      {info && (
        <Card style={{ gap: 14 }}>
          <View style={{ gap: 4 }}>
            <Txt v="bodyS" color={colors.textTertiary}>Done when</Txt>
            <Txt v="bodyMStrong">{info.done}</Txt>
          </View>
          <View style={{ gap: 4 }}>
            <Txt v="bodyS" color={colors.textTertiary}>Why it matters</Txt>
            <Txt v="bodyM" color={colors.textSecondary}>{info.why}</Txt>
          </View>
          {info.levels && <Txt v="bodyS" color={colors.textTertiary}>At your level: {info.levels[level]}</Txt>}
        </Card>
      )}
      {!done && (
        <>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: adjust }} hitSlop={8} onPress={() => { tap(); setAdjust(!adjust); }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingVertical: 4 }}>
            <Txt v="bodyS" color={colors.textSecondary}>{adjust ? 'Hide options' : 'Adjust this mission'}</Txt>
            <View style={{ transform: [{ rotate: adjust ? '180deg' : '0deg' }] }}><Icon name="chevD" size={14} color={colors.textTertiary} /></View>
          </Pressable>
          {adjust && (
            <Card style={{ gap: 10 }}>
              {info && <Row between><View style={{ flex: 1, paddingRight: 12 }}><Txt v="bodyMStrong">Short version</Txt><Txt v="bodyS" color={colors.textTertiary}>{info.short.title} · {info.short.minutes} min</Txt></View><Toggle label="Short version" value={!!h.useShort} onChange={(v) => s.updateHabit(h.id, { useShort: v })} /></Row>}
              {info?.levels && (
                <>
                  <Txt v="bodyS" color={colors.textSecondary}>Your level</Txt>
                  <Tray>{(['beginner', 'intermediate', 'advanced'] as const).map((l) => <Option key={l} label={l === 'intermediate' ? 'Middle' : l[0].toUpperCase() + l.slice(1)} on={level === l} onPress={() => s.updateHabit(h.id, { level: l })} />)}</Tray>
                </>
              )}
              <Txt v="bodyS" color={colors.textSecondary}>Reminder before it starts</Txt>
              <Tray>{([null, 5, 10, 30] as const).map((b) => <Option key={String(b)} label={b === null ? 'Off' : `${b} min`} on={(h.remind?.before ?? 10) === b} onPress={() => s.updateHabit(h.id, { remind: { before: b, overdue: h.remind?.overdue ?? true } })} />)}</Tray>
              <Button label="Not today — move to tomorrow" kind="secondary" onPress={() => { s.skipToday(h.id); router.back(); }} />
              <Txt v="caption" color={colors.textTertiary}>Moving a mission isn’t a miss. It’s back tomorrow.</Txt>
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}

/** XP bar that fills from where you were to where you are now. */
function LevelBar({ from, to, label }: { from: number; to: number; label: string }) {
  const reduce = useReducedMotion();
  const w = useSharedValue(reduce ? to : from);
  useEffect(() => { w.value = withDelay(400, withTiming(to, { duration: reduce ? 0 : 900 })); }, [w, to, reduce]);
  const st = useAnimatedStyle(() => ({ width: `${Math.max(2, w.value * 100)}%` }));
  return (
    <View style={{ alignSelf: 'stretch', gap: 6 }}>
      <View style={{ height: 14, borderRadius: 7, backgroundColor: colors.bgRaised, overflow: 'hidden' }}>
        <Animated.View style={[{ height: '100%', borderRadius: 7, backgroundColor: colors.accent }, st]} />
      </View>
      <Txt v="bodyS" color={colors.textSecondary} center>{label}</Txt>
    </View>
  );
}
