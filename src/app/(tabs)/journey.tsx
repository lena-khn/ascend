import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { cancelAnimation, FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Companion } from '@/components/companion';
import { Icon, type IconName } from '@/components/icon';
import { Card, Row, Screen, SectionHeader, tap, Txt } from '@/components/ui';
import { BOSSES } from '@/data/bosses';
import { pathOfHabit, pathStats, type PathId } from '@/data/paths';
import { NEXT_LEVEL, suggestions, todaysMissions } from '@/lib/adapt';
import { bossProgress } from '@/lib/boss';
import { dateKey } from '@/lib/dates';
import { isDone, useApp, type Habit } from '@/store/app';
import { colors, fonts, pathColors, radius, tint } from '@/theme';

const OFFSETS = [0, 62, 92, 62, 0, -62, -92, -62]; // the winding road
const ROAD_W = 300;

/** Gentle repeating pulse (skipped with reduce motion). Stops as soon as it's no longer wanted. */
function usePulse(on: boolean, amount = 1.08) {
  const reduce = useReducedMotion();
  const v = useSharedValue(1);
  useEffect(() => {
    if (!on || reduce) return;
    v.value = withRepeat(withSequence(withTiming(amount, { duration: 700 }), withTiming(1, { duration: 700 })), -1, false);
    return () => { cancelAnimation(v); v.value = 1; };
  }, [v, on, reduce, amount]);
  return useAnimatedStyle(() => ({ transform: [{ scale: v.value }] }));
}

/** A chunky 3D journey node. Done = filled with a check; current = pulsing with a glow; locked = grey. */
function Node({ icon, color, state, size = 76, label, onPress }: { icon: IconName; color: string; state: 'done' | 'current' | 'open' | 'locked'; size?: number; label: string; onPress?: () => void }) {
  const pulse = usePulse(state === 'current');
  const bg = state === 'done' ? color : state === 'locked' ? colors.bgElevated : tint(color, 0.25);
  return (
    <Animated.View style={[pulse, { borderRadius: size / 2 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}${state === 'done' ? ', done' : state === 'locked' ? ', locked' : ''}`} disabled={!onPress} onPress={() => { tap(); onPress?.(); }}
        style={({ pressed }) => ({ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, borderWidth: 3, borderColor: state === 'locked' ? colors.borderStrong : color, borderBottomWidth: pressed ? 3 : 8, transform: [{ translateY: pressed ? 4 : 0 }], alignItems: 'center', justifyContent: 'center' })}>
        <Icon name={state === 'done' ? 'check' : state === 'locked' ? 'lock' : icon} size={size * 0.42} color={state === 'done' ? colors.bgBase : state === 'locked' ? colors.textTertiary : color} strokeWidth={state === 'done' ? 3.2 : 2.2} />
      </Pressable>
    </Animated.View>
  );
}

/** The trail between two nodes: solid and coloured once walked, dotted ahead. */
function Trail({ from, to, color, walked }: { from: number; to: number; color: string; walked: boolean }) {
  const h = 38;
  const x1 = ROAD_W / 2 + from;
  const x2 = ROAD_W / 2 + to;
  return (
    <Svg width={ROAD_W} height={h} style={{ marginVertical: -4 }} pointerEvents="none">
      <Path d={`M${x1} 0 C ${x1} ${h / 2}, ${x2} ${h / 2}, ${x2} ${h}`} stroke={walked ? color : colors.borderStrong} strokeWidth={walked ? 9 : 6} strokeLinecap="round" strokeDasharray={walked ? undefined : '1 13'} fill="none" opacity={walked ? 0.9 : 1} />
    </Svg>
  );
}

function HereTag({ color, text = 'YOU ARE HERE' }: { color: string; text?: string }) {
  return (
    <View style={{ paddingHorizontal: 10, height: 24, borderRadius: radius.pill, backgroundColor: color, justifyContent: 'center', marginBottom: 6 }}>
      <Txt v="hudS" color={colors.bgBase} style={{ fontSize: 10, letterSpacing: 1.5 }}>{text}</Txt>
    </View>
  );
}

/**
 * The journey: your skill paths first, as a road you walk level by level (with a boss on the
 * way), then today's quest as a winding path ending in a reward chest.
 */
export default function Journey() {
  const s = useApp();
  const today = dateKey();
  const plan = useMemo(() => todaysMissions(s), [s]);
  const missions = [...plan.main];
  const next = missions.find((h) => !isDone(s, h.id, today));
  const doneCount = missions.filter((h) => isDone(s, h.id, today)).length;
  const paths = pathStats(s);
  const spiritual = s.profile.areas.includes('spiritual') || !!s.profile.faith;
  const mine = paths.filter((p) => (!p.private || spiritual) && (s.habits.some((h) => pathOfHabit(h) === p.id) || p.xp > 0));
  const shown = (mine.length ? mine : paths.filter((p) => !p.private).slice(0, 4)).sort((a, b) => b.xp - a.xp);
  const [sel, setSel] = useState<PathId | null>(null);
  const path = paths.find((p) => p.id === (sel ?? shown[0]?.id)) ?? paths[0];
  const color = pathColors[path.id];
  const practice = s.habits.filter((h) => pathOfHabit(h) === path.id);
  const boss = BOSSES.find((b) => b.path === path.id);
  const run = boss ? s.bosses[boss.id] : undefined;
  const bp = boss && run ? bossProgress(boss.id, run, s) : null;
  const tips = suggestions(s);
  const chestOpen = missions.length > 0 && !next;
  const chest = usePulse(chestOpen, 1.1);
  const currentIdx = path.nodes.findIndex((n, i) => !(path.xp > 0 && path.level >= n.level) && (i === 0 || (path.xp > 0 && path.level >= path.nodes[i - 1].level)));

  return (
    <Screen tabs>
      <Row between>
        <Txt v="displayM">Your journey</Txt>
        <Pressable onPress={() => router.push('/tree' as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 34, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
          <Icon name="target" size={14} color={colors.accentLight} /><Txt v="bodyS">Skill tree</Txt>
        </Pressable>
      </Row>

      {/* Skill paths: big, colourful, swipeable, right at the top */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 10 }}>
        {shown.map((p) => {
          const c = pathColors[p.id];
          const on = p.id === path.id;
          return (
            <Pressable key={p.id} onPress={() => { tap(); setSel(p.id); }} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${p.name}, level ${p.level}`}
              style={({ pressed }) => [{ width: 138, borderRadius: radius.xxl, overflow: 'hidden', borderWidth: on ? 2 : 1, borderColor: on ? c : colors.glassBorder, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
              <LinearGradient colors={[tint(c, on ? 0.42 : 0.2), colors.bgSurface]} start={{ x: 0, y: 0 }} end={{ x: 0.4, y: 1 }} style={{ padding: 14, gap: 10, height: 150 }}>
                <Row between>
                  <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: on ? c : tint(c, 0.25), alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name={p.icon} size={22} color={on ? colors.bgBase : c} />
                  </View>
                  <View style={{ minWidth: 34, height: 26, paddingHorizontal: 8, borderRadius: 13, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' }}>
                    <Txt v="hudS" color={c} style={{ letterSpacing: 0 }}>LV{p.level}</Txt>
                  </View>
                </Row>
                <View style={{ flex: 1, justifyContent: 'flex-end', gap: 6 }}>
                  <Txt v="headingS" numberOfLines={1}>{p.name}</Txt>
                  <View style={{ height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
                    <View style={{ width: `${Math.max(4, (p.xp > 0 ? p.progress : 0) * 100)}%`, height: 7, borderRadius: 4, backgroundColor: c }} />
                  </View>
                  <Txt v="caption" color={colors.textSecondary}>{p.max ? 'Max level' : `${p.toNext} XP to LV${p.level + 1}`}</Txt>
                </View>
              </LinearGradient>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* The selected path: banner + road */}
      <Animated.View key={path.id} entering={FadeInDown.duration(320)} style={{ gap: 6 }}>
        <View style={{ borderRadius: radius.xxl, overflow: 'hidden', borderWidth: 1, borderColor: tint(color, 0.5) }}>
          <LinearGradient colors={[tint(color, 0.35), colors.heroMid]} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={{ padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: color, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 5, borderBottomColor: tint('#000000', 0.35) }}>
              <Icon name={path.icon} size={28} color={colors.bgBase} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt v="hudS" color={color}>{path.mission.toUpperCase()}</Txt>
              <Txt v="headingL">{path.name} · Level {path.level}</Txt>
              <Txt v="bodyS" color={colors.textSecondary} numberOfLines={2}>{path.blurb}</Txt>
            </View>
          </LinearGradient>
        </View>

        <View style={{ alignItems: 'center', paddingTop: 14 }}>
          {path.nodes.map((n, i) => {
            const got = path.xp > 0 && path.level >= n.level;
            const current = i === currentIdx;
            const off = OFFSETS[(i * 2) % OFFSETS.length] * 0.85;
            const prevOff = OFFSETS[((i - 1) * 2 + OFFSETS.length) % OFFSETS.length] * 0.85;
            return (
              <View key={n.level} style={{ alignItems: 'center' }}>
                {i > 0 && !(i === 2 && boss) && <Trail from={prevOff} to={off} color={color} walked={got || current} />}
                <View style={{ alignItems: 'center', gap: 4, transform: [{ translateX: off }] }}>
                  {current && <HereTag color={color} />}
                  <Node icon={path.icon} color={color} state={got ? 'done' : current ? 'current' : 'locked'} size={got || current ? 78 : 62} label={`${n.title}, level ${n.level}`} onPress={current || got ? () => router.push(`/tree/${path.id}` as never) : undefined} />
                  <Txt v="bodyMStrong" color={got || current ? colors.textPrimary : colors.textTertiary}>{n.title}</Txt>
                  <Txt v="caption" color={colors.textTertiary} center style={{ maxWidth: 170 }}>{got ? n.meaning : current ? `${path.toNext} XP to go · ${practice.length} practice habit${practice.length === 1 ? '' : 's'}` : `Level ${n.level}`}</Txt>
                </View>
                {i === 1 && boss && (
                  <>
                    <Trail from={off} to={0} color={colors.danger} walked={!!run} />
                    <Pressable onPress={() => router.push(`/boss/${boss.id}` as never)} style={{ alignItems: 'center', gap: 8, paddingVertical: 6 }}>
                      <View style={{ width: 84, height: 84, borderRadius: 24, transform: [{ rotate: '45deg' }], backgroundColor: run?.wonAt ? color : tint(colors.danger, 0.2), borderWidth: 3, borderBottomWidth: 7, borderColor: run?.wonAt ? color : colors.danger, alignItems: 'center', justifyContent: 'center' }}>
                        <View style={{ transform: [{ rotate: '-45deg' }] }}><Icon name={run?.wonAt ? 'check' : 'swords'} size={32} color={run?.wonAt ? colors.bgBase : colors.danger} /></View>
                      </View>
                      <Txt v="hudS" color={run?.wonAt ? color : colors.danger}>{run?.wonAt ? 'BOSS DEFEATED' : 'BOSS'}</Txt>
                      <Txt v="bodyMStrong">{boss.name}</Txt>
                      {!run?.wonAt && bp && (
                        <View style={{ width: 140, height: 8, borderRadius: 4, backgroundColor: colors.bgRaised, overflow: 'hidden' }}>
                          <View style={{ width: `${Math.round(bp.hp * 100)}%`, height: 8, backgroundColor: colors.danger }} />
                        </View>
                      )}
                      <Txt v="caption" color={colors.textTertiary}>{run?.wonAt ? 'Trophy earned' : bp ? `${Math.round(bp.hp * 100)}% health left` : 'Tap to start the fight'}</Txt>
                    </Pressable>
                    <Trail from={0} to={OFFSETS[((i + 1) * 2) % OFFSETS.length] * 0.85} color={color} walked={!!run?.wonAt} />
                  </>
                )}
              </View>
            );
          })}
        </View>
      </Animated.View>

      {/* Today's quest */}
      <SectionHeader title="Today’s quest" action={missions.length ? `${doneCount}/${missions.length}` : undefined} />
      {missions.length > 0 ? (
        <View style={{ alignItems: 'center', paddingVertical: 4 }}>
          <View style={{ width: '100%', height: 10, borderRadius: 5, backgroundColor: colors.bgRaised, overflow: 'hidden', marginBottom: 16 }}>
            <LinearGradient colors={[colors.accentLight, colors.accent]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ width: `${(doneCount / missions.length) * 100}%`, height: 10 }} />
          </View>
          {missions.map((h: Habit, i) => {
            const c = pathColors[pathOfHabit(h)];
            const state = isDone(s, h.id, today) ? 'done' : h === next ? 'current' : 'open';
            const off = OFFSETS[i % OFFSETS.length];
            return (
              <View key={h.id} style={{ alignItems: 'center' }}>
                {i > 0 && <Trail from={OFFSETS[(i - 1) % OFFSETS.length]} to={off} color={c} walked={isDone(s, missions[i - 1].id, today)} />}
                <View style={{ alignItems: 'center', gap: 4, transform: [{ translateX: off }] }}>
                  {state === 'current' && <HereTag color={c} text="NEXT UP" />}
                  <Node icon={h.icon} color={c} state={state} label={h.title} onPress={() => router.push(`/mission/${h.id}` as never)} />
                  <Txt v="bodyS" color={state === 'current' ? colors.textPrimary : colors.textSecondary} center style={{ maxWidth: 150, fontFamily: state === 'current' ? fonts.semibold : fonts.medium }}>{h.title}</Txt>
                </View>
              </View>
            );
          })}
          <Trail from={OFFSETS[(missions.length - 1) % OFFSETS.length]} to={0} color={colors.legendary} walked={chestOpen} />
          <Animated.View style={[{ alignItems: 'center', gap: 6 }, chest]}>
            <View style={{ width: 76, height: 66, borderRadius: 18, backgroundColor: chestOpen ? colors.accent : colors.bgElevated, borderWidth: 3, borderBottomWidth: 8, borderColor: chestOpen ? colors.legendary : colors.borderStrong, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={chestOpen ? 'crown' : 'lock'} size={30} color={chestOpen ? colors.bgBase : colors.textTertiary} />
            </View>
            <Txt v="hudS" color={chestOpen ? colors.legendary : colors.textTertiary}>{chestOpen ? 'DAY COMPLETE!' : 'REWARD CHEST'}</Txt>
          </Animated.View>
        </View>
      ) : (
        <Card><Txt v="bodyM" color={colors.textSecondary}>No missions today. Rest is part of the journey.</Txt></Card>
      )}

      {plan.more.length > 0 && (
        <Card onPress={() => router.push('/quests')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Icon name="plus" size={18} color={colors.accentLight} />
          <Txt v="bodyM" style={{ flex: 1 }}>{plan.more.length} bonus mission{plan.more.length > 1 ? 's' : ''} if you have time</Txt>
          <Icon name="chevR" size={16} color={colors.textTertiary} />
        </Card>
      )}

      {/* The falcon's suggestions to adjust difficulty (accept or not) */}
      {tips.slice(0, 1).map((t) => {
        const h = s.habits.find((x) => x.id === t.habitId);
        return (
          <View key={t.key} style={{ gap: 8 }}>
            <Companion line={t.body} mood={t.kind === 'level-up' ? 'proud' : 'calm'} size={64} />
            <Row gap={10} style={{ justifyContent: 'flex-end' }}>
              <Pressable onPress={() => { tap(); s.dismissAdapt(t.key); }}><Txt v="bodyS" color={colors.textTertiary}>Not now</Txt></Pressable>
              <Pressable onPress={() => { tap(); if (h) s.updateHabit(h.id, t.kind === 'level-up' ? { level: NEXT_LEVEL[h.level ?? 'beginner'], useShort: false, minutes: Math.round((h.minutes ?? 10) * 1.25) } : { useShort: true }); s.dismissAdapt(t.key); }}
                style={{ paddingHorizontal: 14, height: 34, borderRadius: radius.pill, backgroundColor: colors.accent, justifyContent: 'center' }}>
                <Txt v="bodyS" color={colors.textOnAccent}>{t.kind === 'level-up' ? 'Level it up' : 'Make it easier'}</Txt>
              </Pressable>
            </Row>
          </View>
        );
      })}

      {/* Everything else, one tap away */}
      <SectionHeader title="More" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>
        {([
          { icon: 'pen', label: 'Transformation', href: '/transformation' },
          { icon: 'flag', label: 'Quest log', href: '/quests' },
          { icon: 'swords', label: 'Bosses', href: '/bosses' },
          { icon: 'target', label: 'Goals', href: '/goals' },
          { icon: 'dumbbell', label: 'Training', href: '/training' },
          { icon: 'book', label: 'Reading', href: '/reading' },
          { icon: 'smile', label: 'Glow-up', href: '/glowup' },
          { icon: 'calendar', label: 'Mission board', href: '/planner' },
          { icon: 'edit', label: 'Edit my plan', href: '/your-plan' },
        ] as { icon: IconName; label: string; href: string }[]).map((x) => (
          <Pressable key={x.label} onPress={() => { tap(); router.push(x.href as never); }} style={{ width: '31.5%', paddingVertical: 14, alignItems: 'center', gap: 6, borderRadius: radius.lg, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
            <Icon name={x.icon} size={20} color={colors.accentLight} />
            <Txt v="caption" color={colors.textSecondary}>{x.label}</Txt>
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}
