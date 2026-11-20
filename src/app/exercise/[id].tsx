import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useEffect } from 'react';

import { Icon } from '@/components/icon';
import { Card, Empty, Pill, Row, Screen, TopBar, Txt } from '@/components/ui';
import { EXERCISES } from '@/data/training';
import { useApp } from '@/store/app';
import { colors, radius } from '@/theme';

/** Simple looping tempo demo (down 2 s, up 1 s) until filmed demos are added. */
function TempoDemo() {
  const reduce = useReducedMotion();
  const y = useSharedValue(0);
  useEffect(() => { if (!reduce) y.value = withRepeat(withTiming(1, { duration: 2000, easing: Easing.inOut(Easing.quad) }), -1, true); }, [reduce, y]);
  const bar = useAnimatedStyle(() => ({ transform: [{ translateY: y.value * 80 }] }));
  return (
    <View style={{ height: 140, borderRadius: radius.lg, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderSubtle, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <Animated.View style={[{ width: 120, height: 10, borderRadius: 5, backgroundColor: colors.accent, position: 'absolute', top: 24 }, bar]} />
      <Txt v="hudS" color={colors.textTertiary} style={{ position: 'absolute', bottom: 10 }}>TEMPO: 2 S DOWN · 1 S UP</Txt>
    </View>
  );
}

export default function ExerciseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const pr = useApp((s) => s.prs[id ?? '']);
  const ex = EXERCISES.find((e) => e.id === id);
  if (!ex) return <Screen><TopBar /><Empty icon="dumbbell" title="Exercise not found" body="Pick one from your program." /></Screen>;
  return (
    <Screen>
      <TopBar title="" />
      <Txt v="displayM">{ex.name}</Txt>
      <Row gap={6}><Pill label={ex.muscles.toUpperCase()} /><Pill label={ex.equipment.join(' / ').toUpperCase()} /></Row>
      <TempoDemo />
      <Card style={{ gap: 8 }}>
        <Txt v="hudS" color={colors.accentLight}>TECHNIQUE</Txt>
        {ex.cues.map((c, i) => <Row key={c} gap={10}><Txt v="hudS" color={colors.accent}>{i + 1}</Txt><Txt v="bodyM" style={{ flex: 1 }}>{c}</Txt></Row>)}
      </Card>
      <Card style={{ gap: 8 }}>
        <Txt v="hudS" color={colors.textSecondary}>COMMON MISTAKES</Txt>
        {['Rushing reps instead of controlling them', 'Cutting the range of motion short', 'Holding your breath instead of bracing and breathing', 'Adding weight before your form is solid'].map((m) => <Row key={m} gap={8}><Icon name="x" size={14} color={colors.danger} /><Txt v="bodyS" color={colors.textSecondary} style={{ flex: 1 }}>{m}</Txt></Row>)}
      </Card>
      {ex.easier && <Card><Txt v="bodyS" color={colors.textSecondary}>Easier version: {ex.easier}</Txt></Card>}
      {pr !== undefined && <Card><Row between><Txt v="headingS">Your record</Txt><Txt v="hudL">{pr}</Txt></Row></Card>}
      <Txt v="caption" color={colors.textTertiary} center>Video demos come in a later update. Stop if you feel pain and ask a qualified coach to check your form.</Txt>
    </Screen>
  );
}
