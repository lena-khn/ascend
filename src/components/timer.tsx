import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';

import { Ring } from '@/components/rpg';
import { Txt } from '@/components/ui';
import { colors } from '@/theme';

export const buzz = () => { if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning); };

export const fmt = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, Math.floor(s)) % 60).padStart(2, '0')}`;

/** Countdown (or count-up when `seconds` is 0). Wall-clock based so it stays accurate. */
export function useTimer(seconds: number, onDone?: () => void) {
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const started = useRef(0);
  const base = useRef(0);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; }, [onDone]);

  useEffect(() => {
    if (!running) return;
    started.current = Date.now();
    const id = setInterval(() => {
      const e = base.current + (Date.now() - started.current) / 1000;
      if (seconds > 0 && e >= seconds) { setElapsed(seconds); setRunning(false); base.current = seconds; buzz(); done.current?.(); return; }
      setElapsed(e);
    }, 200);
    return () => { clearInterval(id); base.current += (Date.now() - started.current) / 1000; };
  }, [running, seconds]);

  const reset = useCallback(() => { setRunning(false); base.current = 0; setElapsed(0); }, []);
  return { running, elapsed, left: seconds > 0 ? seconds - elapsed : elapsed, start: () => setRunning(true), pause: () => setRunning(false), reset, progress: seconds > 0 ? elapsed / seconds : 0 };
}

export function BigTimer({ value, progress, label, color }: { value: string; progress: number; label?: string; color?: string }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <Ring progress={progress} size={240} stroke={12} color={color}>
        <Txt v="hudXL" style={{ fontSize: 56, lineHeight: 62 }}>{value}</Txt>
        {label && <Txt v="hudS" color={colors.textSecondary}>{label}</Txt>}
      </Ring>
    </View>
  );
}
