import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, FadeOut, FadeOutUp, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { CountUp, ProgressBar, RankBadge } from '@/components/rpg';
import { Button, Orb, success, Txt } from '@/components/ui';
import { PlayerPortrait } from '@/components/player-portrait';
import { bossById } from '@/data/bosses';
import { ACHIEVEMENTS, PRIVATE_ACHIEVEMENTS, STARTER_ACHIEVEMENTS } from '@/data/content';
import { Medal, nextStarterAfter, type StarterId } from '@/components/starter';
import { COSMETICS, unlockedAtLevel } from '@/data/cosmetics';
import { pathById, pathGains } from '@/data/paths';
import { dateKey } from '@/lib/dates';
import { online, postActivity } from '@/lib/social';
import { playSound } from '@/lib/sound';
import { exerciseById } from '@/data/training';
import { levelFromXp } from '@/lib/xp';
import { rankOf, streak, totalXp, useApp, xpOn } from '@/store/app';
import { colors, glow, radius } from '@/theme';
import { duration, easing } from '@/theme/motion';

/** A single rising spark. Particles are skipped when reduce motion is on. */
function Spark({ x, delay, size }: { x: number; delay: number; size: number }) {
  const t = useSharedValue(0);
  useEffect(() => { t.value = withDelay(delay, withRepeat(withTiming(1, { duration: 2400, easing: Easing.out(Easing.quad) }), -1, false)); }, [t, delay]);
  const st = useAnimatedStyle(() => ({ opacity: 1 - t.value, transform: [{ translateY: -t.value * 420 }, { scale: 1 - t.value * 0.5 }] }));
  return <Animated.View style={[{ position: 'absolute', bottom: 120, left: `${x}%`, width: size, height: size, borderRadius: size / 2, backgroundColor: colors.accentLight }, st]} />;
}

function Sparks() {
  const reduce = useReducedMotion();
  const parts = useMemo(() => Array.from({ length: 22 }, (_, i) => ({ x: (i * 37) % 100, delay: (i * 173) % 2400, size: 2 + (i % 4) })), []);
  if (reduce) return null;
  return <View pointerEvents="none" style={{ position: 'absolute', inset: 0 }}>{parts.map((p, i) => <Spark key={i} {...p} />)}</View>;
}

/** 30+ day (or 12+ week) streaks get the full-screen moment; smaller ones a card. */
const bigStreak = (c: { days: number; unit: 'day' | 'week' }) => (c.unit === 'day' ? c.days >= 30 : c.days >= 12);

/** Shows queued rewards one at a time, above every screen. Big moments only for big milestones. */
export function CelebrationHost() {
  const current = useApp((s) => s.celebrations[0]);
  const pop = useApp((s) => s.popCelebration);
  const total = useApp((s) => totalXp(s));
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();

  // Share real milestones with friends (if signed in). Never tasks, reflections or faith.
  useEffect(() => {
    if (!current) return;
    const body = current.type === 'level' ? `reached Level ${current.level}.` : current.type === 'rank' ? `was promoted to ${current.rank}.`
      : current.type === 'boss' ? `defeated ${bossById(current.id)?.name ?? 'a boss'}.` : current.type === 'achievement' ? (PRIVATE_ACHIEVEMENTS.has(current.id) ? null : `unlocked ${ACHIEVEMENTS.find((x) => x.id === current.id)?.name ?? 'an achievement'}.`)
        : current.type === 'allDone' ? 'completed all of today’s missions.' : null;
    if (body && online()) postActivity(current.type === 'allDone' ? 'missions_done' : current.type, body[0].toUpperCase() + body.slice(1)).catch(() => {});
  }, [current]);

  useEffect(() => {
    if (!current) return;
    const smallStreak = current.type === 'streak' && !bigStreak(current);
    if (smallStreak) { success(); playSound('complete'); const t = setTimeout(pop, 3200); return () => clearTimeout(t); }
    if (current.type === 'undo') { const t = setTimeout(pop, 2200); return () => clearTimeout(t); }
    if (current.type === 'xp' || current.type === 'achievement' || current.type === 'pr' || current.type === 'path' || current.type === 'accepted' || current.type === 'newDay') {
      if (current.type === 'path' || current.type === 'accepted') success();
      if (current.type === 'achievement' || current.type === 'path') playSound('complete');
      const t = setTimeout(pop, current.type === 'xp' ? 1600 : current.type === 'accepted' ? 1300 : 2600);
      return () => clearTimeout(t);
    }
    success();
    if (current.type === 'level' || current.type === 'rank' || current.type === 'boss' || current.type === 'streak') playSound('levelup');
  }, [current, pop]);

  if (!current) return null;

  if (current.type === 'accepted' || current.type === 'newDay' || current.type === 'path') {
    const p = current.type === 'path' ? pathById(current.id as never) : null;
    const node = p?.nodes.find((n) => n.level === (current as { level: number }).level);
    const top = current.type === 'accepted' ? 'MISSION ACCEPTED' : current.type === 'newDay' ? 'NEW DAY · MISSIONS REFRESHED' : `${p!.name.toUpperCase()} · LEVEL ${current.level}`;
    const sub = current.type === 'accepted' ? current.title : current.type === 'newDay' ? `${current.count} missions are ready. Let’s go.` : node ? `Unlocked: ${node.title}` : 'Your skill grew from real work.';
    return (
      <Animated.View key={`${current.type}-${top}`} entering={ZoomIn.duration(duration.base).easing(easing.enter)} exiting={FadeOutUp.duration(duration.fast)} pointerEvents="none"
        style={[{ position: 'absolute', top: insets.top + 8, left: 20, right: 20, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.xl, backgroundColor: colors.accentSoft, borderWidth: 1, borderColor: colors.accent }, glow]}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={p ? p.icon : current.type === 'accepted' ? 'swords' : 'sun'} size={20} color={colors.textOnAccent} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt v="hudS" color={colors.accentLight}>{top}</Txt>
          <Txt v="bodyMStrong" numberOfLines={1}>{sub}</Txt>
        </View>
      </Animated.View>
    );
  }

  if (current.type === 'undo') {
    return (
      <Animated.View key={`undo-${current.title}`} entering={FadeInDown.duration(duration.base).easing(easing.enter)} exiting={FadeOutUp.duration(duration.fast)} pointerEvents="none"
        accessibilityLiveRegion="polite"
        style={[{ position: 'absolute', top: insets.top + 8, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, maxWidth: '92%', paddingLeft: 12, paddingRight: 18, borderRadius: radius.pill, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderStrong }, glow]}>
        <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.bgRaised, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="refresh" size={16} color={colors.textPrimary} />
        </View>
        <View style={{ flexShrink: 1 }}>
          <Txt v="bodyMStrong" numberOfLines={1}>Undone: {current.title}</Txt>
          <Txt v="caption" color={colors.textSecondary}>{current.xp > 0 ? `${current.xp} XP removed · tap again to complete` : 'Tap again to complete'}</Txt>
        </View>
      </Animated.View>
    );
  }

  if (current.type === 'xp' || current.type === 'pr') {
    const pr = current.type === 'pr';
    return (
      <Animated.View key={pr ? current.label : `${current.label}-${current.amount}`} entering={FadeInDown.duration(duration.base).easing(easing.enter)} exiting={FadeOutUp.duration(duration.fast)} pointerEvents="none"
        style={[{ position: 'absolute', top: insets.top + 8, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 10, height: 52, paddingLeft: 12, paddingRight: 18, borderRadius: radius.pill, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.accent }, glow]}>
        <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={pr ? 'trophy' : 'bolt'} size={16} color={colors.textOnAccent} filled={!pr} />
        </View>
        <Txt v="hudM" color={colors.accentLight}>{pr ? 'NEW PR' : `+${current.amount} XP`}</Txt>
        <Txt v="bodyS" color={colors.textSecondary} numberOfLines={1} style={{ maxWidth: 170 }}>{pr ? exerciseById(current.label)?.name ?? current.label : current.label}</Txt>
      </Animated.View>
    );
  }

  if (current.type === 'streak') {
    const big = bigStreak(current);
    const label = `${current.days}-${current.unit.toUpperCase()} STREAK`;
    const body = big ? `${current.days} ${current.unit}s in a row: “${current.title}”.` : current.title;
    if (!big) {
      return (
        <Animated.View entering={FadeInDown.duration(duration.slow).easing(easing.enter)} exiting={FadeOut.duration(duration.fast)}
          style={[{ position: 'absolute', left: 20, right: 20, bottom: insets.bottom + 104, borderRadius: radius.xl, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.accent }, glow]}>
          <Pressable onPress={pop} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 }}>
            <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="flame" size={22} color={colors.textOnAccent} filled />
              <Txt v="hudS" color={colors.textOnAccent} style={{ letterSpacing: 0, marginTop: -2 }}>{current.days}</Txt>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt v="hudS" color={colors.accentLight}>{label}</Txt>
              <Txt v="headingS" numberOfLines={1}>{body}</Txt>
              {current.xp > 0 && <Txt v="bodyS" color={colors.textSecondary}>Milestone bonus +{current.xp} XP</Txt>}
            </View>
          </Pressable>
        </Animated.View>
      );
    }
    return (
      <Animated.View entering={FadeIn.duration(duration.base)} exiting={FadeOut.duration(duration.base)} style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.96)' }}>
        <Orb size={560} color="#FFFFFF" opacity={0.08} style={{ top: '10%', left: '-20%' }} />
        <Sparks />
        <View style={{ position: 'absolute', left: 24, right: 24, top: '22%', alignItems: 'center', gap: 12 }}>
          <Animated.View entering={ZoomIn.duration(duration.celebrate).easing(easing.enter)} style={[{ width: 150, height: 150, borderRadius: 75, backgroundColor: colors.accentSoft, borderWidth: 2, borderColor: colors.accent, alignItems: 'center', justifyContent: 'center' }, glow]}>
            <Icon name="flame" size={44} color={colors.accent} filled />
            <Txt v="hudXL">{current.days}</Txt>
          </Animated.View>
          <Txt v="hudS" color={colors.accentLight} style={{ letterSpacing: 4 }}>{label}</Txt>
          <Txt v="bodyM" color={colors.textSecondary} center style={{ maxWidth: 300 }}>{body}</Txt>
          {current.xp > 0 && <Txt v="hudM" color={colors.accentLight}>+{current.xp} XP</Txt>}
        </View>
        <View style={{ position: 'absolute', left: 24, right: 24, bottom: insets.bottom + 24 }}>
          <Button label="Keep going" onPress={pop} />
        </View>
      </Animated.View>
    );
  }

  if (current.type === 'achievement') {
    const a = ACHIEVEMENTS.find((x) => x.id === current.id);
    if (!a) { pop(); return null; }
    const starter = (STARTER_ACHIEVEMENTS as readonly string[]).includes(a.id);
    const upNext = nextStarterAfter(a.id, useApp.getState().achievements);
    return (
      <Animated.View entering={FadeInDown.duration(duration.slow).easing(easing.enter)} exiting={FadeOut.duration(duration.fast)}
        style={{ position: 'absolute', left: 20, right: 20, bottom: insets.bottom + 104, borderRadius: radius.xl, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderStrong }}>
        <Pressable onPress={pop} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 }}>
          {starter
            ? <Animated.View entering={ZoomIn.duration(duration.slow).easing(easing.enter)}><Medal id={a.id as StarterId} earned size={52} /></Animated.View>
            : <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}><Icon name="star" size={24} color={colors.accentLight} /></View>}
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Txt v="hudS" color={colors.accentLight}>{starter ? 'FIRST MARK EARNED' : 'ACHIEVEMENT UNLOCKED'}</Txt>
            <Txt v="headingS" numberOfLines={1}>{a.name}</Txt>
            <Txt v="bodyS" color={colors.textSecondary} numberOfLines={2}>{a.detail}</Txt>
            {upNext && <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>Next: {upNext.name}</Txt>}
          </View>
        </Pressable>
      </Animated.View>
    );
  }

  // ---- Full-screen moments: level, rank, community, all missions done -------------------
  const r = rankOf(useApp.getState());
  const unlocked = null as { name: string; min: number } | null;
  const boss = current.type === 'boss' ? bossById(current.id) : null;
  const title = current.type === 'level' ? 'LEVEL UP' : current.type === 'rank' ? 'RANK PROMOTION' : current.type === 'community' ? 'COMMUNITY UNLOCKED' : current.type === 'boss' ? 'BOSS DEFEATED' : 'ALL MISSIONS DONE';
  const big = current.type === 'level' ? `Level ${current.level}` : current.type === 'rank' ? current.rank : current.type === 'community' ? current.name : boss ? boss.name : 'Day complete';
  const rewards = current.type === 'level' ? unlockedAtLevel(current.level) : boss ? COSMETICS.filter((c) => c.id === boss.reward) : [];
  const st = useApp.getState();
  const gains = Object.entries(pathGains(st, dateKey())).sort((a, b) => b[1] - a[1]).slice(0, 2);
  const tone = st.prefs.tone;
  const body = current.type === 'boss' ? 'A real goal, actually finished. That one is yours forever.'
    : current.type === 'level' ? (tone === 'direct' ? 'Earned, not given. Next level is waiting.' : tone === 'calm' ? 'Steady steps got you here. Keep the pace that works for you.' : 'Every level here is real effort. Be proud of this one.')
    : current.type === 'rank' ? `You earned ${current.rank}.${unlocked && unlocked.min > 0 ? ` ${unlocked.name} is open.` : ''}`
      : current.type === 'community' ? 'Meet people at the same stage as you.' : 'You did what you said you would. Rest well.';
  const showHero = current.type === 'level' || current.type === 'rank' || current.type === 'boss';

  return (
    <Animated.View entering={FadeIn.duration(duration.base)} exiting={FadeOut.duration(duration.base)} style={{ position: 'absolute', inset: 0, backgroundColor: showHero ? '#000000' : 'rgba(0,0,0,0.96)' }}>
      {!showHero && <Orb size={560} color="#FFFFFF" opacity={0.08} style={{ top: '10%', left: '-20%' }} />}
      {showHero && (
        <Animated.View entering={FadeIn.duration(duration.celebrate * 1.5)} style={{ position: 'absolute', top: insets.top + 30, left: 0, right: 0, height: '50%' }}>
          {/* The character takes the stage (the animated rig replaces this portrait when it lands). */}
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-start', overflow: 'hidden' }}><PlayerPortrait height={Math.max(height * 0.62, width * 1.6)} aura={1} base="#000000" fadeSides /></View>
          <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', '#000000']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '35%' }} />
        </Animated.View>
      )}
      <Sparks />
      <View style={{ position: 'absolute', left: 24, right: 24, bottom: insets.bottom + (current.type === 'allDone' ? 196 : 150), alignItems: 'center', gap: 10 }}>
        <Animated.View entering={ZoomIn.duration(duration.celebrate).easing(easing.enter)} style={{ alignItems: 'center', gap: 8 }}>
          <Txt v="hudS" color={colors.accentLight} style={{ letterSpacing: 4 }}>{title}</Txt>
          <Txt v="displayL" center style={{ fontSize: 40, lineHeight: 46, textShadowColor: colors.accent, textShadowRadius: 18 }}>{big}</Txt>
          {current.type === 'rank' && <RankBadge name={current.rank} />}
          {current.type === 'level' && <CountUp value={total} suffix=" XP" v="hudM" color={colors.textSecondary} />}
        </Animated.View>
        <Txt v="bodyM" color={colors.textSecondary} center style={{ maxWidth: 300 }}>{body}</Txt>
        {gains.length > 0 && (current.type === 'level' || current.type === 'boss') && <Txt v="bodyS" color={colors.accentLight} center>Today you trained {gains.map(([p, x]) => `${pathById(p as never).name} +${x}`).join(' · ')}</Txt>}
        {rewards.map((x) => (
          <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, height: 36, borderRadius: radius.pill, backgroundColor: colors.accentSoft, borderWidth: 1, borderColor: colors.accent }}>
            <Icon name="crown" size={14} color={colors.accentLight} /><Txt v="bodyS">Unlocked: {x.name} ({x.kind})</Txt>
          </View>
        ))}
        {current.type === 'level' && <Txt v="hudS" color={colors.textTertiary}>{r.next ? `${r.toNext.toLocaleString('en-US')} XP TO ${r.next.name.toUpperCase()}` : 'HIGHEST RANK'}</Txt>}
        {current.type === 'allDone' && <DaySummary />}
      </View>
      <View style={{ position: 'absolute', left: 24, right: 24, bottom: insets.bottom + 24, gap: 10 }}>
        {(current.type === 'community' || (unlocked && unlocked.min > 0)) && <Button label="Open community" onPress={() => { pop(); router.push('/servers' as never); }} />}
        {current.type === 'allDone' && <Button label="Share my day" kind="secondary" onPress={() => { pop(); router.push('/community'); }} />}
        {rewards.length > 0 && <Button label="Equip on my character" kind="secondary" onPress={() => { pop(); router.push('/character'); }} />}
        <Button label="Continue" kind={current.type === 'community' || (unlocked && unlocked.min > 0) ? 'ghost' : 'primary'} onPress={pop} />
      </View>
    </Animated.View>
  );
}

/** The end of a full day (peak-end): what today added, read from real progress. */
function DaySummary() {
  const st = useApp.getState();
  const today = dateKey();
  const gained = xpOn(st, today);
  const lv = levelFromXp(totalXp(st));
  const days = streak(st);
  return (
    <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 6, padding: 14, borderRadius: radius.xl, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderSubtle }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
        <View style={{ alignItems: 'center' }}><Txt v="hudL">+{gained}</Txt><Txt v="caption" color={colors.textTertiary}>XP today</Txt></View>
        <View style={{ alignItems: 'center' }}><Txt v="hudL">{days}</Txt><Txt v="caption" color={colors.textTertiary}>day streak</Txt></View>
        <View style={{ alignItems: 'center' }}><Txt v="hudL">{lv.level}</Txt><Txt v="caption" color={colors.textTertiary}>level</Txt></View>
      </View>
      <ProgressBar progress={lv.progress} height={6} />
      <Txt v="caption" color={colors.textSecondary} center>{lv.toNext.toLocaleString('en-US')} XP to level {lv.level + 1}</Txt>
    </View>
  );
}
