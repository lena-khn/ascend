// Quit Counter UI pieces: the live clock, the progress ring, the milestone timeline, cards and the
// milestone celebration. All numbers are worked out from the saved start time and Date.now().
import { router } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Modal, Share, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedProps, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming, ZoomIn } from 'react-native-reanimated';
import Svg, { Circle, Line } from 'react-native-svg';

import { Icon } from '@/components/icon';
import { Burst, PressScale } from '@/components/motion';
import { ProgressBar } from '@/components/rpg';
import { Button, Label, Row, success, tap, Toggle, Txt } from '@/components/ui';
import {
  allMilestones, categoryInfo, HOUR, quitXpRef, isStandard, milestoneLabel, milestoneXp, mostRelevant, pad2, parts, progress, type QuitCategory, type QuitTimer,
} from '@/lib/quit-core';
import { useApp } from '@/store/app';
import { colors, fonts, glow, gutter, radius } from '@/theme';

/** Re-renders every `ms`; the value is always the real current time, never a counter. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** Records milestones reached while a quit screen is open (and once on mount). */
export function useQuitMilestoneCheck() {
  const check = useApp((s) => s.checkQuitMilestones);
  useEffect(() => {
    check();
    const t = setInterval(() => check(), 15_000);
    return () => clearInterval(t);
  }, [check]);
}

/** Frosted tray of equal options; the chosen one fills white. Never wraps. */
export function Tray({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
      {children}
    </View>
  );
}
export function TrayOption({ on, onPress, label, sub }: { on: boolean; onPress: () => void; label: string; sub?: string }) {
  return (
    <PressScale onPress={() => { tap(); onPress(); }} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={sub ? `${label}, ${sub}` : label} scaleTo={0.95}
      style={[{ flex: 1, minWidth: 0, minHeight: sub ? 54 : 44, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2, paddingVertical: 6, backgroundColor: on ? colors.accent : 'transparent' }, on ? glow : null]}>
      <Label v="bodyMStrong" center color={on ? colors.textOnAccent : colors.textPrimary} style={{ alignSelf: 'stretch', fontVariant: ['tabular-nums'] }}>{label}</Label>
      {sub && <Label v="caption" center color={on ? 'rgba(0,0,0,0.55)' : colors.textTertiary} style={{ alignSelf: 'stretch', fontSize: 10 }}>{sub}</Label>}
    </PressScale>
  );
}

/** Category tiles (3 per row) in the quick-add style. */
export function CategoryGrid({ value, onChange }: { value: QuitCategory | null; onChange: (c: QuitCategory) => void }) {
  const ids: QuitCategory[] = ['alcohol', 'vaping', 'cigarettes', 'nicotine', 'drugs', 'social', 'gaming', 'spending', 'custom'];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {ids.map((id) => {
        const c = categoryInfo(id);
        const on = value === id;
        const short = id === 'nicotine' ? 'Nicotine' : id === 'drugs' ? 'Drugs' : id === 'social' ? 'Social media' : id === 'gaming' ? 'Gaming' : id === 'spending' ? 'Spending' : id === 'custom' ? 'Other' : c.title;
        return (
          <PressScale key={id} onPress={() => { tap(); onChange(id); }} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={c.title} scaleTo={0.95}
            style={[{ flexBasis: '30%', flexGrow: 1, minWidth: 0, height: 72, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 4,
              borderWidth: 1, borderColor: on ? colors.accent : colors.glassBorder, backgroundColor: on ? colors.accent : colors.glassCard }, on ? glow : null]}>
            <Icon name={c.icon} size={18} color={on ? colors.textOnAccent : colors.textSecondary} strokeWidth={on ? 2.2 : 1.8} />
            <Label v="bodyS" center color={on ? colors.textOnAccent : colors.textPrimary} style={{ alignSelf: 'stretch', fontFamily: on ? fonts.semibold : fonts.medium }}>{short}</Label>
          </PressScale>
        );
      })}
    </View>
  );
}

// ---- The clock ---------------------------------------------------------------------------------
/** "YOU'VE BEEN FREE FOR" + DD : HH : MM : SS. Sized from the screen so it never wraps (320px and up). */
export function QuitClock({ t, now, inset = 32 }: { t: QuitTimer; now: number; inset?: number }) {
  const { width } = useWindowDimensions();
  const p = parts(t.startedAt, now);
  const groups = [
    { v: String(p.days).padStart(2, '0'), l: p.days === 1 ? 'DAY' : 'DAYS' },
    { v: pad2(p.hours), l: 'HRS' },
    { v: pad2(p.minutes), l: 'MIN' },
    { v: pad2(p.seconds), l: 'SEC' },
  ];
  const chars = groups.reduce((a, g) => a + g.v.length, 0);
  const avail = Math.min(width, 520) - gutter * 2 - inset - 3 * 14;
  const size = Math.max(22, Math.min(48, Math.floor(avail / (chars * 0.66))));
  return (
    <View accessibilityRole="timer" accessibilityLabel={`${t.goal === 'quit' ? 'Free' : 'In control'} for ${p.days} days, ${p.hours} hours, ${p.minutes} minutes`} style={{ alignItems: 'center', gap: 8 }}>
      <Txt v="hudS" color={colors.textSecondary} style={{ letterSpacing: 2 }}>{t.goal === 'quit' ? 'YOU’VE BEEN FREE FOR' : 'IN CONTROL FOR'}</Txt>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        {groups.map((g, i) => (
          <View key={g.l} style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
            {i > 0 && <Txt allowFontScaling={false} style={{ fontFamily: fonts.bold, fontSize: size, lineHeight: size * 1.1, width: 14, textAlign: 'center', color: colors.textTertiary }}>:</Txt>}
            <View style={{ alignItems: 'center' }}>
              <Txt allowFontScaling={false} style={{ fontFamily: fonts.bold, fontSize: size, lineHeight: size * 1.1, letterSpacing: -1, fontVariant: ['tabular-nums'], color: i === 0 ? colors.textPrimary : colors.accentLight }}>{g.v}</Txt>
              <Txt v="caption" allowFontScaling={false} color={colors.textTertiary} style={{ letterSpacing: 1 }}>{g.l}</Txt>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

// ---- Progress ring ---------------------------------------------------------------------------
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * A dial: 60 fine ticks (every fifth longer) that light up as the period fills, a thin arc that eases
 * to the progress, and a small glowing head at its tip that breathes slowly (still with reduce motion).
 */
export function ProgressRing({ progress: value, size = 220, stroke = 6, ticks = size >= 120, children }: { progress: number; size?: number; stroke?: number; ticks?: boolean; children?: ReactNode }) {
  const reduce = useReducedMotion();
  const pad = ticks ? 8 : 0; // room for the head's glow
  const r = (size - stroke) / 2 - pad;
  const c = 2 * Math.PI * r;
  const mid = size / 2;
  const v = Math.max(0, Math.min(1, value));
  const p = useSharedValue(0);
  const glow = useSharedValue(0);
  useEffect(() => { p.value = withTiming(v, { duration: reduce ? 0 : 900, easing: Easing.out(Easing.cubic) }); }, [v, reduce, p]);
  useEffect(() => {
    if (reduce) return;
    glow.value = withDelay(400, withRepeat(withTiming(1, { duration: 2400, easing: Easing.inOut(Easing.quad) }), -1, true));
  }, [reduce, glow]);
  const arc = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - p.value) }));
  const head = useAnimatedProps(() => ({ cx: mid + r * Math.cos(2 * Math.PI * p.value), cy: mid + r * Math.sin(2 * Math.PI * p.value) }));
  const halo = useAnimatedProps(() => ({ cx: mid + r * Math.cos(2 * Math.PI * p.value), cy: mid + r * Math.sin(2 * Math.PI * p.value), opacity: 0.12 + 0.18 * glow.value }));
  const inner = r - stroke / 2 - 7;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        {ticks && Array.from({ length: 60 }, (_, i) => {
          const a = (i / 60) * 2 * Math.PI;
          const major = i % 5 === 0;
          const len = major ? 7 : 3.5;
          const lit = i / 60 < v;
          return (
            <Line key={i} x1={mid + inner * Math.cos(a)} y1={mid + inner * Math.sin(a)} x2={mid + (inner - len) * Math.cos(a)} y2={mid + (inner - len) * Math.sin(a)}
              stroke={lit ? colors.accent : major ? colors.textTertiary : colors.borderStrong} strokeWidth={major ? 1.6 : 1} strokeLinecap="round" opacity={lit ? (major ? 1 : 0.75) : 1} />
          );
        })}
        <Circle cx={mid} cy={mid} r={r} stroke={colors.bgRaised} strokeWidth={stroke} fill="none" />
        <AnimatedCircle cx={mid} cy={mid} r={r} stroke={colors.accent} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${c} ${c}`} animatedProps={arc} />
        {ticks && v > 0.004 && <AnimatedCircle r={stroke * 1.9} fill={colors.accent} animatedProps={halo} />}
        {ticks && v > 0.004 && <AnimatedCircle r={stroke * 0.95} fill={colors.accent} stroke={colors.bgBase} strokeWidth={2} animatedProps={head} />}
      </Svg>
      <View style={{ width: ticks ? Math.max(0, (inner - 10) * 2) : size - stroke * 2 - 4, alignItems: 'center' }}>{children}</View>
    </View>
  );
}

// ---- Milestones --------------------------------------------------------------------------------
/** Vertical timeline: reached (badge kept forever), current period progress, and what's next. */
export function MilestoneTimeline({ t, now }: { t: QuitTimer; now: number }) {
  const elapsedH = Math.max(0, now - t.startedAt) / HOUR;
  const list = allMilestones(t);
  const next = list.find((h) => h > elapsedH);
  const refs = useApp((s) => s.xp);
  const paid = useMemo(() => new Set(refs.filter((e) => e.source === 'quit').map((e) => e.ref)), [refs]);
  return (
    <View>
      {list.map((h, i) => {
        const badge = t.milestones[String(h)] !== undefined;
        const nowReached = h <= elapsedH;
        const isNext = h === next;
        const last = i === list.length - 1;
        const at = t.startedAt + h * HOUR;
        const status = nowReached ? (badge ? `Reached ${new Date(t.milestones[String(h)] ?? at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Reached')
          : badge ? 'Badge earned in an earlier period'
            : isNext ? `in ${countdown(at - now)}` : new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
        // XP: paid once per kind of timer and milestone; time before tracking (or already paid) shows none.
        const xp = isStandard(h) ? milestoneXp(h) : 0;
        const isPaid = paid.has(quitXpRef(t, h));
        const xpText = !xp ? '' : isPaid ? `+${xp} XP` : badge || at < t.xpFrom ? 'badge only' : `+${xp} XP`;
        return (
          <View key={h} style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ width: 28, alignItems: 'center' }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: nowReached || badge ? colors.accent : 'transparent', borderWidth: 1.5, borderColor: nowReached || badge ? colors.accent : isNext ? colors.accentLight : colors.borderStrong }}>
                <Icon name={nowReached || badge ? 'star' : isNext ? 'flag' : 'lock'} size={13} color={nowReached || badge ? colors.textOnAccent : isNext ? colors.accentLight : colors.textTertiary} filled={nowReached || badge} />
              </View>
              {!last && <View style={{ flex: 1, width: 2, minHeight: 14, backgroundColor: nowReached ? colors.accent : colors.borderStrong }} />}
            </View>
            <View style={{ flex: 1, minWidth: 0, paddingBottom: last ? 0 : 14, gap: 1 }}>
              <Row between gap={8}>
                <Txt v="bodyMStrong" numberOfLines={1} color={nowReached || badge || isNext ? colors.textPrimary : colors.textSecondary} style={{ flexShrink: 1 }}>{milestoneLabel(h)}{isStandard(h) ? '' : ' · custom'}</Txt>
                {!!xpText && <Txt v="caption" color={isPaid ? colors.accentLight : colors.textTertiary}>{xpText}</Txt>}
              </Row>
              <Txt v="caption" numberOfLines={1} color={colors.textTertiary}>{status}</Txt>
            </View>
          </View>
        );
      })}
    </View>
  );
}

export const countdown = (ms: number) => {
  const p = parts(0, ms);
  if (p.days >= 1) return `${p.days}d ${p.hours}h`;
  if (p.hours >= 1) return `${p.hours}h ${p.minutes}m`;
  return `${p.minutes}m ${p.seconds}s`;
};

// ---- Cards -------------------------------------------------------------------------------------
/** One timer in a list: name, compact time, a bar to the next milestone. */
export function QuitProgressCard({ t, now }: { t: QuitTimer; now: number }) {
  const p = parts(t.startedAt, now);
  const pr = progress(t, now);
  const info = categoryInfo(t.category);
  return (
    <PressScale accessibilityRole="button" accessibilityLabel={`${t.title}, ${p.days} days`} onPress={() => { tap(); router.push(`/break/quit/${t.id}` as never); }}
      style={{ padding: 16, gap: 12, borderRadius: radius.xxl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
      <Row gap={12}>
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={info.icon} size={18} color={colors.accent} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt v="headingS" numberOfLines={1}>{t.title}</Txt>
          <Txt v="bodyS" numberOfLines={1} color={colors.textTertiary}>{t.goal === 'quit' ? 'Quitting' : `Cutting down${t.limit ? ` · max ${t.limit.amount} ${t.limit.unit}/${t.limit.per}` : ''}`}</Txt>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Txt v="hudM">{p.days > 0 ? `${p.days}d ${p.hours}h` : `${p.hours}h ${p.minutes}m`}</Txt>
          <Txt v="caption" color={colors.textTertiary}>{t.goal === 'quit' ? 'free' : 'in control'}</Txt>
        </View>
      </Row>
      {pr.next && (
        <Row gap={10}>
          <ProgressBar progress={pr.fraction} height={6} style={{ flex: 1 }} />
          <Txt v="caption" color={colors.textSecondary} numberOfLines={1}>Next: {milestoneLabel(pr.next)}</Txt>
        </Row>
      )}
    </PressScale>
  );
}

/** Home: the single most relevant active timer. Never says what it is for (Home is often seen by others). */
export function QuitHomeCard() {
  const timers = useApp((s) => s.quit.timers);
  const now = useNow(60_000);
  const t = useMemo(() => mostRelevant(timers, now), [timers, now]);
  if (!t) return null;
  const p = parts(t.startedAt, now);
  const unseen = Object.keys(t.milestones).some((h) => !t.seen.includes(Number(h)));
  const time = p.days >= 1 ? `${p.days} day${p.days === 1 ? '' : 's'}` : p.hours >= 1 ? `${p.hours} hour${p.hours === 1 ? '' : 's'}` : `${p.minutes} min`;
  return (
    <PressScale accessibilityRole="button" accessibilityLabel={`Your quit journey: ${time} ${t.goal === 'quit' ? 'free' : 'in control'}. View progress`} onPress={() => { tap(); router.push(`/break/quit/${t.id}` as never); }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderRadius: radius.xxl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: unseen ? colors.accent : colors.glassBorder }}>
      <ProgressRing progress={progress(t, now).fraction} size={40} stroke={3}>
        <Icon name={unseen ? 'star' : 'shield'} size={14} color={colors.accent} filled={unseen} />
      </ProgressRing>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>Your Quit Journey</Txt>
        <Txt v="bodyMStrong" numberOfLines={1}>{time} {t.goal === 'quit' ? 'free' : 'in control'}{unseen ? ' · new milestone' : ''}</Txt>
      </View>
      <Row gap={2} style={{ flexShrink: 0 }}>
        <Txt v="bodyS" color={colors.textSecondary}>View progress</Txt>
        <Icon name="chevR" size={14} color={colors.textTertiary} />
      </Row>
    </PressScale>
  );
}

/** Small stat tile that never wraps its number. */
export function QuitStat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1, minWidth: 0, padding: 12, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder, gap: 2 }}>
      <Label v="hudM" style={{ alignSelf: 'stretch' }}>{value}</Label>
      <Txt v="caption" color={colors.textTertiary} numberOfLines={2}>{label}</Txt>
    </View>
  );
}

/** Safety advice for the category (alcohol and drugs: urgent; nicotine: where to get proven help). */
export function SafetyCard({ category, compact }: { category: QuitCategory; compact?: boolean }) {
  const s = categoryInfo(category).safety;
  if (!s) return null;
  const urgent = s.level === 'urgent';
  return (
    <View accessibilityRole={urgent ? 'alert' : undefined} style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: radius.xl, backgroundColor: urgent ? 'rgba(255,107,107,0.08)' : colors.glassCard, borderWidth: 1, borderColor: urgent ? 'rgba(255,107,107,0.45)' : colors.glassBorder }}>
      <Icon name={urgent ? 'heart' : 'users'} size={16} color={urgent ? colors.danger : colors.textSecondary} />
      <View style={{ flex: 1, gap: 4 }}>
        <Txt v="bodyMStrong">{urgent ? 'Your safety first' : 'Proven help is available'}</Txt>
        <Txt v="bodyS" color={colors.textSecondary} numberOfLines={compact ? 3 : undefined}>{s.text}</Txt>
      </View>
    </View>
  );
}

// ---- Celebration ------------------------------------------------------------------------------
/** A milestone moment: badge, the number, XP if it paid, and an optional share. Shown once per milestone. */
export function MilestoneCelebration({ t, hours, onClose }: { t: QuitTimer; hours: number; onClose: () => void }) {
  const reduce = useReducedMotion();
  const [named, setNamed] = useState(false);
  const [shownAt] = useState(() => Date.now());
  const xp = useApp((s) => s.xp.find((e) => e.source === 'quit' && e.ref?.endsWith(`:${hours}`) && e.at >= (t.milestones[String(hours)] ?? 0) - 5000)?.amount ?? 0);
  useEffect(() => { success(); }, []);
  const label = milestoneLabel(hours);
  const free = t.goal === 'quit' ? 'free' : 'in control';
  const share = async () => {
    tap();
    const msg = named ? `${label} ${free} from ${t.title.toLowerCase()}. One day at a time. #ASCEND` : `${label} ${free}. One day at a time. #ASCEND`;
    await Share.share({ message: msg }).catch(() => {});
  };
  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <Animated.View entering={FadeIn.duration(220)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.94)', alignItems: 'center', justifyContent: 'center', padding: gutter }}>
        <View style={{ width: '100%', maxWidth: 380, alignItems: 'center', gap: 14 }}>
          <View style={{ width: 150, height: 150, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ position: 'absolute', top: 0, left: 0 }}><Burst fire at={shownAt} color={colors.accent} size={150} /></View>
            <Animated.View entering={reduce ? undefined : ZoomIn.duration(520).easing(Easing.out(Easing.back(1.6)))}
              style={[{ width: 130, height: 130, borderRadius: 65, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }, glow]}>
              <Icon name="star" size={30} color={colors.textOnAccent} filled />
              <Label v="hudL" center color={colors.textOnAccent} style={{ alignSelf: 'stretch', paddingHorizontal: 10 }}>{label.replace(' hours', 'h').replace(' days', 'd')}</Label>
            </Animated.View>
          </View>
          <Txt v="hudS" color={colors.accentLight} style={{ letterSpacing: 3 }}>MILESTONE REACHED</Txt>
          <Txt v="displayM" center>{label} {free}</Txt>
          <Txt v="bodyM" color={colors.textSecondary} center>You chose this hour after hour. Take a moment to notice what you’ve done.</Txt>
          {xp > 0 && <Txt v="hudM" color={colors.accentLight}>+{xp} XP · badge added to your profile</Txt>}
          {xp === 0 && <Txt v="bodyS" color={colors.textTertiary} center>Badge added to this timer.</Txt>}
          <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 6 }}>
            <Button label="Continue" onPress={onClose} />
            <Button label="Share (optional)" kind="secondary" icon="share" onPress={share} />
            <ToggleLine value={named} onChange={setNamed} label="Say what I’m quitting in the shared text" />
            <Txt v="caption" color={colors.textTertiary} center>Nothing is posted for you. Sharing only happens if you choose an app to share to.</Txt>
          </View>
        </View>
      </Animated.View>
    </Modal>
  );
}

/** Shows the next uncelebrated milestone of a timer, one at a time. */
export function MilestoneCelebrations({ t }: { t: QuitTimer }) {
  const markSeen = useApp((s) => s.markQuitSeen);
  const pending = Object.keys(t.milestones).map(Number).filter((h) => !t.seen.includes(h)).sort((a, b) => b - a);
  if (!pending.length) return null;
  // Several at once (e.g. after days away): celebrate the biggest, mark the rest seen.
  return <MilestoneCelebration key={pending[0]} t={t} hours={pending[0]} onClose={() => markSeen(t.id, pending)} />;
}

// ---- Picking a moment (start date, when a setback happened) ---------------------------------------
/** Date and time steppers in local time, stored as epoch ms. Clamped to [min, max]. Works on every platform. */
export function WhenPicker({ value, onChange, min = -Infinity, max }: { value: number; onChange: (ms: number) => void; min?: number; max?: number }) {
  const now = useNow(30_000);
  const set = (ms: number) => { tap(); onChange(Math.max(min, Math.min(max ?? now, ms))); };
  const d = new Date(value);
  const shift = (fn: (x: Date) => void) => { const x = new Date(value); fn(x); set(x.getTime()); };
  const step = (label: string, a11y: string, onPress: () => void) => (
    <PressScale accessibilityRole="button" accessibilityLabel={a11y} onPress={onPress} scaleTo={0.92}
      style={{ width: 44, height: 44, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgElevated }}>
      <Txt v="headingM">{label}</Txt>
    </PressScale>
  );
  return (
    <View style={{ gap: 8, padding: 8, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
      <Row gap={8}>
        {step('‹', 'One day earlier', () => shift((x) => x.setDate(x.getDate() - 1)))}
        <View style={{ flex: 1, minWidth: 0, alignItems: 'center' }}>
          <Label v="bodyMStrong" center style={{ alignSelf: 'stretch' }}>{d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</Label>
        </View>
        {step('›', 'One day later', () => shift((x) => x.setDate(x.getDate() + 1)))}
      </Row>
      <Row gap={8}>
        {step('−', 'One hour earlier', () => shift((x) => x.setHours(x.getHours() - 1)))}
        <View style={{ flex: 1, minWidth: 0, alignItems: 'center' }}>
          <Txt v="hudM">{pad2(d.getHours())}:{pad2(d.getMinutes())}</Txt>
        </View>
        {step('+', 'One hour later', () => shift((x) => x.setHours(x.getHours() + 1)))}
      </Row>
      <Row gap={8}>
        {step('−', '15 minutes earlier', () => set(value - 15 * 60_000))}
        <Txt v="caption" color={colors.textTertiary} center style={{ flex: 1 }}>15 minutes</Txt>
        {step('+', '15 minutes later', () => set(value + 15 * 60_000))}
      </Row>
    </View>
  );
}

/** A visible label with a switch (the switch alone only has an accessibility label). */
export function ToggleLine({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <Row gap={12}>
      <Txt v="bodyS" color={colors.textSecondary} style={{ flex: 1, minWidth: 0 }}>{label}</Txt>
      <Toggle value={value} onChange={onChange} label={label} />
    </Row>
  );
}
