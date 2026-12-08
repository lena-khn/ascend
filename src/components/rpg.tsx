import { useEffect, useRef, useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { LinearGradient as LG } from 'expo-linear-gradient';

import { Icon } from '@/components/icon';
import { Card, Label, Row, Txt } from '@/components/ui';
import { levelFromXp, rankFromXp, RANKS } from '@/lib/xp';
import { colors, radius, tint } from '@/theme';
import { duration, easing } from '@/theme/motion';

/**
 * Bar that animates to `progress` (0–1). Steel-blue fill (deep → light) unless `color` given.
 * `level`: when it goes up, the bar fills to the end first and rolls over into the new level, instead
 * of sliding backwards. `glintOn`: when this number rises (e.g. total XP), a soft band of light passes
 * along the fill once, so a gain is seen where it lands. Both step aside for reduce motion.
 */
export function ProgressBar({ progress, height = 8, color, style, level, glintOn }: { progress: number; height?: number; color?: string; style?: StyleProp<ViewStyle>; level?: number; glintOn?: number }) {
  const reduce = useReducedMotion();
  const clamped = Math.max(0, Math.min(1, progress || 0));
  const p = useSharedValue(reduce ? clamped : 0);
  const w = useSharedValue(0);
  const g = useSharedValue(0);
  const lastLevel = useRef(level);
  const lastGlint = useRef(glintOn);
  useEffect(() => {
    const rolled = level !== undefined && lastLevel.current !== undefined && level > lastLevel.current;
    lastLevel.current = level;
    if (reduce) { p.value = clamped; return; }
    p.value = rolled
      ? withSequence(withTiming(1, { duration: duration.fill * 0.6, easing: easing.standard }), withTiming(0, { duration: 0 }), withDelay(120, withTiming(clamped, { duration: duration.fill, easing: easing.standard })))
      : withTiming(clamped, { duration: duration.fill, easing: easing.standard });
  }, [clamped, reduce, p, level]);
  useEffect(() => {
    const rose = glintOn !== undefined && lastGlint.current !== undefined && glintOn > lastGlint.current;
    lastGlint.current = glintOn;
    if (!rose || reduce) return;
    g.value = 0;
    g.value = withDelay(duration.fill * 0.5, withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }));
  }, [glintOn, reduce, g]);
  // Slide a full-width fill in from the left (a transform: no layout pass per frame, unlike animating width).
  const fill = useAnimatedStyle(() => ({ opacity: w.value > 0 ? 1 : 0, transform: [{ translateX: (p.value - 1) * w.value }] }));
  // The glint travels across the filled part only (it is a child of the fill, which clips it).
  const glint = useAnimatedStyle(() => ({ opacity: g.value <= 0 || g.value >= 1 ? 0 : Math.sin(g.value * Math.PI), transform: [{ translateX: (1 - p.value) * w.value + (g.value * 1.2 - 0.2) * p.value * w.value }] }));
  return (
    <View onLayout={(e) => { w.value = e.nativeEvent.layout.width; }} style={[{ height, borderRadius: height / 2, backgroundColor: colors.bgRaised, overflow: 'hidden' }, style]}>
      <Animated.View style={[{ width: '100%', height, borderRadius: height / 2, overflow: 'hidden' }, fill]}>
        {color ? <View style={{ flex: 1, backgroundColor: color }} /> : <LG colors={[colors.steelDeep, colors.steel]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />}
        {glintOn !== undefined && (
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, width: 56 }, glint]}>
            <LG colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.85)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
          </Animated.View>
        )}
      </Animated.View>
    </View>
  );
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Circular progress, used for daily progress and consistency score. */
export function Ring({ progress, size = 120, stroke = 10, children, color }: { progress: number; size?: number; stroke?: number; children?: React.ReactNode; color?: string }) {
  const reduce = useReducedMotion();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = useSharedValue(reduce ? progress : 0);
  useEffect(() => { p.value = reduce ? progress : withTiming(Math.max(0, Math.min(1, progress)), { duration: duration.fill, easing: easing.standard }); }, [progress, reduce, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - p.value) }));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Defs>
          <LinearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={color ?? colors.steelDeep} />
            <Stop offset="1" stopColor={color ?? colors.steel} />
          </LinearGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.bgRaised} strokeWidth={stroke} fill="none" />
        <AnimatedCircle cx={size / 2} cy={size / 2} r={r} stroke="url(#ring)" strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${c} ${c}`} animatedProps={props} />
      </Svg>
      {children}
    </View>
  );
}

/** Number that counts up to `value` (the XP counter). */
export function CountUp({ value, prefix = '', suffix = '', v = 'hudL' as const, color = colors.textPrimary }: { value: number; prefix?: string; suffix?: string; v?: 'hudXL' | 'hudL' | 'hudM' | 'hudS'; color?: string }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (reduce) return; // reduce motion: render the final value directly (below)
    const start = from.current; // where the number is right now, even mid-animation
    const t0 = Date.now();
    let raf = 0;
    const step = () => {
      const k = Math.min(1, (Date.now() - t0) / duration.fill);
      const eased = 1 - Math.pow(1 - k, 3);
      const next = Math.round(start + (value - start) * eased);
      from.current = next;
      setShown((old) => (old === next ? old : next)); // only re-render when the digits change
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, reduce]);
  return <Txt v={v} color={color}>{prefix}{(reduce ? value : shown).toLocaleString('en-US')}{suffix}</Txt>;
}

export function XPBar({ total }: { total: number }) {
  const l = levelFromXp(total);
  return (
    <View style={{ gap: 8 }}>
      <Row between>
        <Txt v="hudM" color={colors.accent}>LV {l.level}</Txt>
        <Txt v="bodyS" color={colors.textSecondary}>{l.intoLevel.toLocaleString('en-US')} / {l.levelSize.toLocaleString('en-US')} XP</Txt>
      </Row>
      <ProgressBar progress={l.progress} />
    </View>
  );
}

export function LevelBadge({ level, size = 56 }: { level: number; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2.5, borderColor: colors.accent, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}>
      <Txt v="hudS" color={colors.textTertiary}>LV</Txt>
      <Txt v="hudM">{level}</Txt>
    </View>
  );
}

export function RankBadge({ name }: { name: string }) {
  const rank = RANKS.find((r) => r.name === name) ?? RANKS[0];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 28, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: tint(rank.color, 0.14), borderWidth: 1, borderColor: tint(rank.color, 0.5), alignSelf: 'flex-start' }}>
      <View style={{ width: 9, height: 9, backgroundColor: rank.color, transform: [{ rotate: '45deg' }], borderRadius: 1.5 }} />
      <Txt v="hudS" color={rank.color}>{rank.name.toUpperCase()}</Txt>
    </View>
  );
}

export function RankLine({ total, achievements, bestStreak }: { total: number; achievements: number; bestStreak: number }) {
  const r = rankFromXp(total, achievements, bestStreak);
  return (
    <View style={{ gap: 8 }}>
      <Row between>
        <RankBadge name={r.rank.name} />
        <Txt v="bodyS" color={colors.textSecondary}>{r.next ? (r.toNext > 0 ? `${r.toNext.toLocaleString('en-US')} XP to ${r.next.name}` : `${r.next.name}: ${r.requirements.find((p) => p.have < p.need)?.label ?? 'almost there'}`) : 'Highest rank'}</Txt>
      </Row>
      <ProgressBar progress={r.progress} height={6} color={r.next?.color} />
    </View>
  );
}

export function Avatar({ name, size = 44, highlight }: { name: string; size?: number; highlight?: boolean }) {
  const initials = name.replace(/[^a-zA-Z ]/g, ' ').trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';
  return (
    <LG colors={[colors.borderStrong, colors.bgElevated]} style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', borderWidth: highlight ? 2 : 1, borderColor: highlight ? colors.accent : colors.borderStrong }}>
      <Txt v={size > 50 ? 'hudL' : 'hudM'}>{initials}</Txt>
    </LG>
  );
}

export function StatTile({ value, label, icon, color = colors.accent }: { value: string; label: string; icon?: Parameters<typeof Icon>[0]['name']; color?: string }) {
  return (
    <Card style={{ flex: 1, gap: 4, padding: 14 }}>
      {icon && <Icon name={icon} size={18} color={color} />}
      <Txt v="hudL" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{value}</Txt>
      <Label v="bodyS" color={colors.textSecondary}>{label}</Label>
    </Card>
  );
}

export function LeaderRow({ rank, name, meta, xp, you }: { rank: number; name: string; meta: string; xp: number; you?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.lg, borderWidth: 1, borderColor: you ? colors.accent : colors.borderSubtle, backgroundColor: you ? colors.accentSoft : colors.bgSurface }}>
      <Txt v="hudM" color={you ? colors.accent : rank <= 3 ? colors.legendary : colors.textSecondary} style={{ width: 28, textAlign: 'center' }}>{rank}</Txt>
      <Avatar name={name} size={40} highlight={you} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="bodyMStrong">{name}{you ? ' (you)' : ''}</Txt>
        <Txt v="bodyS" color={colors.textTertiary}>{meta}</Txt>
      </View>
      <Txt v="hudM" color={you ? colors.accent : colors.textPrimary}>{xp.toLocaleString('en-US')}</Txt>
    </View>
  );
}

const RARITY = { rare: colors.rare, epic: colors.epic, legendary: colors.legendary } as const;

export function AchievementBadge({ name, rarity, locked, detail }: { name: string; rarity: keyof typeof RARITY; locked?: boolean; detail?: string }) {
  const c = locked ? colors.textTertiary : RARITY[rarity];
  return (
    <View style={{ width: '31%', alignItems: 'center', gap: 8, paddingVertical: 14, paddingHorizontal: 6, borderRadius: radius.lg, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderSubtle, opacity: locked ? 0.6 : 1 }}>
      <View style={{ width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: tint(c, 0.16), borderWidth: 1.5, borderColor: tint(c, 0.6) }}>
        <Icon name={locked ? 'lock' : 'star'} size={26} color={c} strokeWidth={1.8} />
      </View>
      <Txt v="bodyS" center numberOfLines={2}>{name}</Txt>
      <Label v="hudS" color={c}>{locked ? 'LOCKED' : rarity.toUpperCase()}</Label>
      {detail && <Txt v="caption" color={colors.textTertiary} center numberOfLines={2}>{detail}</Txt>}
    </View>
  );
}
