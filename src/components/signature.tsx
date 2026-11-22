import { useEffect, useState } from 'react';
import { PanResponder, Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { tap, Txt } from '@/components/ui';
import { colors, radius } from '@/theme';

const pt = (x: number, y: number) => `${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}`;

/** Draw a signature with a finger. Calls onChange with SVG path data ('' when cleared). */
export function SignaturePad({ value, onChange, height = 150 }: { value: string; onChange: (d: string) => void; height?: number }) {
  const [d, setD] = useState(value);
  const [strokes, setStrokes] = useState(0);
  // Report the finished path after each stroke (not on every move).
  useEffect(() => { if (strokes > 0) onChange(d.trim()); }, [strokes]); // eslint-disable-line react-hooks/exhaustive-deps
  // Built once; handlers only touch the ref and state setters, never during render.
  const [responder] = useState(() => {
    let path = value;
    return {
      reset: () => { path = ''; },
      pan: PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false, // keep the stroke even inside a scroll view
        onPanResponderGrant: (e) => { path += `M${pt(e.nativeEvent.locationX, e.nativeEvent.locationY)} `; setD(path); },
        onPanResponderMove: (e) => { path += `L${pt(e.nativeEvent.locationX, e.nativeEvent.locationY)} `; setD(path); },
        onPanResponderRelease: () => setStrokes((n) => n + 1),
      }),
    };
  });

  return (
    <View style={{ gap: 6 }}>
      <View {...responder.pan.panHandlers} accessibilityLabel="Signature pad. Draw your signature with your finger." style={{ height, borderRadius: radius.xl, backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: colors.glassBorder, overflow: 'hidden' }}>
        <Svg width="100%" height={height} pointerEvents="none">
          <Path d={d || 'M0 0'} stroke={colors.textPrimary} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </Svg>
        {!d && <Txt v="bodyS" color={colors.textTertiary} center style={{ position: 'absolute', left: 0, right: 0, top: height / 2 - 8 }} pointerEvents="none">Sign here with your finger</Txt>}
        <View pointerEvents="none" style={{ position: 'absolute', left: 20, right: 20, bottom: 30, height: 1, backgroundColor: colors.borderStrong }} />
      </View>
      {!!d && (
        <Pressable onPress={() => { tap(); responder.reset(); setD(''); onChange(''); }} style={{ alignSelf: 'flex-end', padding: 4 }}>
          <Txt v="bodyS" color={colors.textSecondary}>Clear</Txt>
        </Pressable>
      )}
    </View>
  );
}

/** Render a saved signature, scaled to fit. */
export function Signature({ d, height = 70 }: { d: string; height?: number }) {
  return (
    <Svg width="100%" height={height} viewBox="0 0 340 150" preserveAspectRatio="xMinYMid meet">
      <Path d={d} stroke={colors.textPrimary} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}
