import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, ZoomIn } from 'react-native-reanimated';

import { Icon } from '@/components/icon';
import { BigTimer, fmt, useTimer } from '@/components/timer';
import { Button, Card, Chip, IconTile, Orb, Row, Screen, success, tap, TopBar, Txt } from '@/components/ui';
import { COMEBACK_SITUATIONS, LOW_MOODS, quoteFor, SUPPORT, type ResetAction, type Situation } from '@/data/reset';
import { comebackStats, useApp, type Tone } from '@/store/app';
import { colors, glow, radius } from '@/theme';
import { duration, easing } from '@/theme/motion';

type Stage = 'pick' | 'message' | 'timer' | 'done' | 'support' | 'rest';

/** "Feeling low?" (kind=low) and Comeback Mode (kind=comeback) share one flow. */
export default function Reset() {
  const { kind: k } = useLocalSearchParams<{ kind?: string }>();
  const kind: 'low' | 'comeback' = k === 'comeback' ? 'comeback' : 'low';
  const s = useApp();
  const [stage, setStage] = useState<Stage>('pick');
  const [sit, setSit] = useState<Situation | null>(null);
  const [action, setAction] = useState<ResetAction | null>(null);
  const tone = s.prefs.tone;
  const timer = useTimer((action?.minutes ?? 5) * 60, () => success());
  const stats = comebackStats(s);
  const list = kind === 'comeback' ? COMEBACK_SITUATIONS : LOW_MOODS;

  const complete = () => {
    s.logMood({ mood: sit?.id ?? 'unknown', action: action?.title, done: true, kind });
    timer.reset();
    setStage('done');
  };

  const orbs = <Orb size={520} color={colors.accent} opacity={stage === 'done' ? 0.5 : 0.28} style={{ left: -100, top: -120 }} />;

  if (stage === 'support') {
    return (
      <Screen orbs={orbs} footer={<Button label="Back to home" kind="secondary" onPress={() => router.replace('/')} />}>
        <TopBar title="" />
        <Txt v="displayM">{SUPPORT.title}</Txt>
        <Txt v="bodyL" color={colors.textSecondary}>{SUPPORT.body}</Txt>
        <Card><Txt v="bodyM">There’s no challenge here and nothing to complete. Taking care of yourself comes first.</Txt></Card>
      </Screen>
    );
  }

  if (stage === 'rest') {
    return (
      <Screen orbs={orbs} footer={<Button label="Done" onPress={() => router.replace('/')} />}>
        <TopBar title="" />
        <Txt v="displayM">Rest is part of the plan.</Txt>
        <Txt v="bodyL" color={colors.textSecondary}>Get water, food or sleep if you need it. Your streak and progress are safe. Come back when you’re ready.</Txt>
      </Screen>
    );
  }

  if (stage === 'done') {
    return (
      <Screen orbs={orbs} footer={<><Button label="Another small task" onPress={() => { setAction(sit?.actions.find((a) => a !== action) ?? null); setStage(sit ? 'message' : 'pick'); }} /><Button label="Stop and rest" kind="ghost" onPress={() => setStage('rest')} /></>}>
        <View style={{ flex: 1, alignItems: 'center', gap: 16, paddingTop: 120 }}>
          <Animated.View entering={ZoomIn.duration(duration.celebrate).easing(easing.enter)} style={[{ width: 96, height: 96, borderRadius: 48, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }, glow]}>
            <Icon name="check" size={44} color={colors.textOnAccent} strokeWidth={3} />
          </Animated.View>
          <Animated.View entering={FadeInDown.delay(200).duration(duration.slow)} style={{ alignItems: 'center', gap: 10 }}>
            <Txt v="displayL" center>{kind === 'comeback' ? 'YOU SHOWED UP.\nTHAT MATTERS.' : 'Nice. That counts.'}</Txt>
            <Txt v="hudL" color={colors.accentLight}>+{kind === 'comeback' ? 20 : 10} XP</Txt>
            <Txt v="bodyM" color={colors.textSecondary} center style={{ maxWidth: 300 }}>{kind === 'comeback' ? 'You turned a moment of guilt into a moment of action. Your comeback starts with one decision.' : 'Small actions change how the next hour feels.'}</Txt>
            <Txt v="hudS" color={colors.textTertiary}>COMEBACKS: {stats.comebacks} · RESETS: {stats.resets}</Txt>
          </Animated.View>
        </View>
      </Screen>
    );
  }

  if (stage === 'timer' && action) {
    return (
      <Screen orbs={orbs} footer={<><Button label="I did it" onPress={complete} /><Button label="Stop — I need rest" kind="ghost" onPress={() => { timer.reset(); setStage('rest'); }} /></>}>
        <TopBar title="" />
        <Txt v="hudS" color={colors.accentLight} center>ONE ACTION. ONE STEP.</Txt>
        <Txt v="displayM" center>{action.title}</Txt>
        <BigTimer value={fmt(timer.left)} progress={timer.progress} label={timer.running ? 'YOU’RE DOING IT' : 'READY'} />
        <Row gap={10}>
          <Button label={timer.running ? 'Pause' : timer.elapsed ? 'Resume' : 'Start timer'} style={{ flex: 1 }} kind="secondary" onPress={timer.running ? timer.pause : timer.start} />
        </Row>
        <Card style={{ gap: 6 }}>{action.steps.map((st, i) => <Row key={st} gap={10}><Txt v="hudS" color={colors.accent}>{i + 1}</Txt><Txt v="bodyM" style={{ flex: 1 }}>{st}</Txt></Row>)}</Card>
        <Txt v="caption" color={colors.textTertiary} center>Adjust anything to your body and situation. Stop if something hurts.</Txt>
      </Screen>
    );
  }

  if (stage === 'message' && sit) {
    return (
      <Screen orbs={orbs} footer={<Button label="Skip — I’ll rest instead" kind="ghost" onPress={() => setStage('rest')} />}>
        <TopBar title="" />
        <Animated.View entering={FadeIn.duration(duration.slow)} style={{ gap: 14 }}>
          <Txt v="displayM">{sit.tone[tone]}</Txt>
          <Txt v="bodyM" color={colors.accentLight}>“{quoteFor(sit.id)}”</Txt>
        </Animated.View>
        <Row gap={8}>
          {(['direct', 'supportive', 'calm'] as Tone[]).map((t) => <Chip key={t} label={t[0].toUpperCase() + t.slice(1)} selected={tone === t} onPress={() => s.setPrefs({ tone: t })} />)}
        </Row>
        <Txt v="hudS" color={colors.textTertiary}>PICK ONE SMALL ACTION</Txt>
        <View style={{ gap: 10 }}>
          {sit.actions.map((a) => (
            <Card key={a.title} onPress={() => { setAction(a); setStage('timer'); }} accent={a === action ? colors.accent : undefined}>
              <Row>
                <IconTile icon={a.icon} color={colors.accentLight} />
                <View style={{ flex: 1, gap: 2 }}><Txt v="headingS">{a.title}</Txt><Txt v="bodyS" color={colors.textTertiary}>{a.minutes} min</Txt></View>
                <Icon name="chevR" size={18} color={colors.textTertiary} />
              </Row>
            </Card>
          ))}
        </View>
      </Screen>
    );
  }

  return (
    <Screen orbs={orbs}>
      <TopBar title="" />
      <Txt v="hudS" color={colors.accentLight}>{kind === 'comeback' ? 'COMEBACK MODE' : 'INSTANT RESET'}</Txt>
      <Txt v="displayL">{kind === 'comeback' ? 'You can’t change yesterday. You can change what you do next.' : 'How are you feeling right now?'}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {list.map((x) => (
          <Pressable key={x.id} onPress={() => { tap(); setSit(x); setAction(null); setStage('message'); }}
            style={{ paddingHorizontal: 16, paddingVertical: 14, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.bgSurface, width: kind === 'comeback' ? '100%' : '48.5%' }}>
            <Txt v="bodyMStrong">{x.label}</Txt>
          </Pressable>
        ))}
      </View>
      <Pressable onPress={() => setStage('support')} style={{ paddingVertical: 12 }}>
        <Txt v="bodyS" color={colors.textSecondary} center>I’m not okay / I need support →</Txt>
      </Pressable>
      {stats.total > 0 && <Txt v="hudS" color={colors.textTertiary} center>YOUR COMEBACKS: {stats.comebacks} · RESETS: {stats.resets}</Txt>}
    </Screen>
  );
}
