// Guided breathing for the urge tool: 3 slow breaths, 4 seconds in and 6 out. The orb grows and
// shrinks with the breath, a thin arc shows how far through the phase you are, and the seconds count
// down inside. Reduce motion keeps the countdown and arc and holds the orb still.
import { useEffect, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing, interpolate, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming, ZoomIn,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { Icon } from '@/components/icon';
import { Button, tap, Txt } from '@/components/ui';
import { colors, fonts, gutter } from '@/theme';

const IN = 4;
const OUT = 6;
const BREATHS = 3;
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export function Breathe({ onDone }: { onDone: () => void }) {
  const reduce = useReducedMotion();
  const { width } = useWindowDimensions();
  const S = Math.min(width - gutter * 2, 280);
  const [phase, setPhase] = useState<'in' | 'out'>('in');
  const [count, setCount] = useState(0);
  const [secs, setSecs] = useState(IN);
  const done = count >= BREATHS;
  const len = phase === 'in' ? IN : OUT;

  const breath = useSharedValue(0); // 0 = empty lungs, 1 = full
  const arc = useSharedValue(0); // progress through the current phase

  // One phase: animate, count down each second, then switch.
  useEffect(() => {
    if (done) {
      breath.value = withTiming(0.55, { duration: 900, easing: Easing.out(Easing.cubic) });
      arc.value = withTiming(1, { duration: 300 });
      return;
    }
    tap();
    breath.value = withTiming(phase === 'in' ? 1 : 0, { duration: len * 1000, easing: Easing.inOut(Easing.sin) });
    arc.value = 0;
    arc.value = withTiming(1, { duration: len * 1000, easing: Easing.linear });
    const tick = setInterval(() => setSecs((x) => Math.max(1, x - 1)), 1000);
    const end = setTimeout(() => {
      if (phase === 'in') { setPhase('out'); setSecs(OUT); }
      else { setCount((c) => c + 1); setPhase('in'); setSecs(IN); }
    }, len * 1000);
    return () => { clearInterval(tick); clearTimeout(end); };
  }, [phase, count, done, len, breath, arc]);

  const R = S / 2 - 4;
  const C = 2 * Math.PI * R;
  const arcProps = useAnimatedProps(() => ({ strokeDashoffset: C * (1 - arc.value) }));
  const orb = useAnimatedStyle(() => ({
    transform: [{ scale: reduce ? 0.85 : interpolate(breath.value, [0, 1], [0.62, 1]) }],
  }));
  // One faint outline that leads the orb slightly: enough to show the breath's direction.
  const trail = useAnimatedStyle(() => ({ transform: [{ scale: reduce ? 1.2 : interpolate(breath.value, [0, 1], [0.8, 1.32]) }] }));

  const core = S * 0.46;
  const label = done ? 'Well done' : phase === 'in' ? 'Breathe in' : 'Breathe out';

  return (
    <>
      <Txt v="headingL">Take a few slow breaths</Txt>
      <View style={{ alignItems: 'center', paddingVertical: 12 }}>
        <View style={{ width: S, height: S, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={S} height={S} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
            <Circle cx={S / 2} cy={S / 2} r={R} stroke={colors.bgRaised} strokeWidth={2} fill="none" />
            <AnimatedCircle cx={S / 2} cy={S / 2} r={R} stroke={colors.accent} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeDasharray={`${C} ${C}`} animatedProps={arcProps} />
          </Svg>
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: core, height: core, borderRadius: core / 2, borderWidth: 1, borderColor: colors.borderStrong }, trail]} />
          <Animated.View style={[{ width: core, height: core, borderRadius: core / 2, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }, orb]}>
            {done ? (
              <Animated.View entering={reduce ? undefined : ZoomIn.duration(420).easing(Easing.out(Easing.back(1.8)))}>
                <Icon name="check" size={core * 0.32} color={colors.textOnAccent} strokeWidth={2.6} />
              </Animated.View>
            ) : (
              <Txt allowFontScaling={false} style={{ fontFamily: fonts.bold, fontSize: core * 0.36, lineHeight: core * 0.42, color: colors.textOnAccent, fontVariant: ['tabular-nums'] }}>{secs}</Txt>
            )}
          </Animated.View>
        </View>
        <Txt v="headingL" center style={{ marginTop: 14 }}>{label}</Txt>
        <Dots count={count} done={done} />
      </View>
      <Button label={done ? 'Next' : 'Skip'} kind={done ? 'primary' : 'secondary'} onPress={onDone} />
    </>
  );
}

/** Three breaths: done ones filled, the current one a stretched pill that pulses gently. */
function Dots({ count, done }: { count: number; done: boolean }) {
  return (
    <View accessibilityLabel={done ? 'All 3 breaths done' : `Breath ${count + 1} of ${BREATHS}`} style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
      {Array.from({ length: BREATHS }, (_, i) => <Dot key={i} state={i < count || done ? 'done' : i === count ? 'now' : 'next'} />)}
    </View>
  );
}

function Dot({ state }: { state: 'done' | 'now' | 'next' }) {
  const reduce = useReducedMotion();
  const w = useSharedValue(8);
  const o = useSharedValue(0.3);
  useEffect(() => {
    w.value = withTiming(state === 'now' ? 24 : 8, { duration: 380, easing: Easing.out(Easing.cubic) });
    o.value = state === 'next' ? withTiming(0.25) : state === 'done' ? withTiming(1) : reduce ? 1 : withSequence(withTiming(0.5, { duration: 0 }), withTiming(1, { duration: 600 }));
  }, [state, w, o, reduce]);
  const st = useAnimatedStyle(() => ({ width: w.value, opacity: o.value }));
  return <Animated.View style={[{ height: 8, borderRadius: 4, backgroundColor: colors.accent }, st]} />;
}
