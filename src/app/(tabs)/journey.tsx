import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { cancelAnimation, FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Companion } from '@/components/companion';
import { Icon, type IconName } from '@/components/icon';
import { StarterMarks } from '@/components/starter';
import { Card, Row, Screen, SectionHeader, tap, Txt } from '@/components/ui';
import { BOSSES } from '@/data/bosses';
import { pathOfHabit, pathStats, type PathId } from '@/data/paths';
import { NEXT_LEVEL, suggestions, todaysMissions } from '@/lib/adapt';
import { bossProgress } from '@/lib/boss';
import { currentRun } from '@/lib/break-core';
import { dateKey } from '@/lib/dates';
import { isDone, useApp, type Habit } from '@/store/app';
import { colors, fonts, pathColors, radius, tint } from '@/theme';

const OFFSETS = [0, 62, 92, 62, 0, -62, -92, -62]; // the winding road
const ROAD_W = 300;
type NodeState = 'done' | 'current' | 'open' | 'locked';

/** Gentle repeating pulse (skipped with reduce motion). Stops as soon as it's no longer wanted. */
function usePulse(on: boolean, amount = 1.06) {
  const reduce = useReducedMotion();
  const v = useSharedValue(1);
  useEffect(() => {
    if (!on || reduce) return;
    v.value = withRepeat(withSequence(withTiming(amount, { duration: 900 }), withTiming(1, { duration: 900 })), -1, false);
    return () => { cancelAnimation(v); v.value = 1; };
  }, [v, on, reduce, amount]);
  return useAnimatedStyle(() => ({ transform: [{ scale: v.value }] }));
}

/**
 * A journey node with a soft raised edge. Done = filled with a check; current = a calm halo and a
 * slow pulse; locked = quiet grey, smaller, so the road ahead doesn't shout.
 */
function Node({ icon, color, state, size = 72, label, onPress }: { icon: IconName; color: string; state: NodeState; size?: number; label: string; onPress?: () => void }) {
  const pulse = usePulse(state === 'current');
  const locked = state === 'locked';
  const bg = state === 'done' ? color : locked ? colors.bgSurface : tint(color, 0.18);
  const edge = state === 'done' ? tint('#000000', 0.35) : locked ? colors.borderSubtle : tint(color, 0.45);
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center' }}>
      {state === 'current' && <View pointerEvents="none" style={{ position: 'absolute', width: size + 20, height: size + 20, borderRadius: (size + 20) / 2, backgroundColor: tint(color, 0.08), borderWidth: 1, borderColor: tint(color, 0.25) }} />}
      <Animated.View style={[pulse, { borderRadius: size / 2 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${label}${state === 'done' ? ', done' : locked ? ', locked' : ''}`} disabled={!onPress} onPress={() => { tap(); onPress?.(); }}
          style={({ pressed }) => ({
            width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center',
            borderWidth: locked ? 1 : 2, borderColor: locked ? colors.borderStrong : color, borderBottomWidth: pressed || locked ? 2 : 5, borderBottomColor: pressed ? color : edge,
            transform: [{ translateY: pressed ? 3 : 0 }],
          })}>
          <Icon name={state === 'done' ? 'check' : locked ? 'lock' : icon} size={size * 0.38} color={state === 'done' ? colors.bgBase : locked ? colors.textTertiary : color} strokeWidth={state === 'done' ? 3 : 2} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

/** The trail between two nodes: a solid line once walked, fine dots ahead. Stops short of labels. */
function Trail({ from, to, color, walked }: { from: number; to: number; color: string; walked: boolean }) {
  const h = 50;
  const pad = 10;
  const x1 = ROAD_W / 2 + from;
  const x2 = ROAD_W / 2 + to;
  return (
    <Svg width={ROAD_W} height={h} pointerEvents="none">
      <Path d={`M${x1} ${pad} C ${x1} ${h / 2}, ${x2} ${h / 2}, ${x2} ${h - pad}`} stroke={walked ? color : colors.borderStrong} strokeWidth={walked ? 5 : 4} strokeLinecap="round" strokeDasharray={walked ? undefined : '0.5 10'} fill="none" opacity={walked ? 0.65 : 1} />
    </Svg>
  );
}

function HereTag({ color, text = 'YOU ARE HERE' }: { color: string; text?: string }) {
  return (
    <View style={{ paddingHorizontal: 10, minHeight: 22, borderRadius: radius.pill, backgroundColor: color, justifyContent: 'center', marginTop: 2 }}>
      <Txt v="hudS" allowFontScaling={false} numberOfLines={1} color={colors.bgBase} style={{ fontSize: 10, letterSpacing: 1.2 }}>{text}</Txt>
    </View>
  );
}

/**
 * The journey: your skill paths first, as a road you walk level by level (with a boss on the
 * way), then today's quest as a winding path ending in the daily reward.
 */
export default function Journey() {
  const s = useApp();
  const today = dateKey();
  const plan = useMemo(() => todaysMissions(s), [s]);
  const missions = [...plan.main];
  const next = missions.find((h) => !isDone(s, h.id, today));
  const doneCount = missions.filter((h) => isDone(s, h.id, today)).length;
  const paths = pathStats(s);
  const breakLive = s.breaks.habits.filter((h) => !h.archivedAt);
  const breakBest = Math.max(0, ...breakLive.map((h) => currentRun(s.breaks.marks[h.id], today)));
  const breakLine = breakLive.length ? `${breakLive.length} habit${breakLive.length > 1 ? 's' : ''} you’re changing · best current run ${breakBest} day${breakBest === 1 ? '' : 's'}` : 'Take control: reduce or stop a habit that holds you back.';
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
  const chest = usePulse(chestOpen, 1.05);
  const currentIdx = path.nodes.findIndex((n, i) => !(path.xp > 0 && path.level >= n.level) && (i === 0 || (path.xp > 0 && path.level >= path.nodes[i - 1].level)));

  return (
    <Screen tabs>
      <Row between gap={10}>
        <Txt v="displayM" numberOfLines={1} style={{ flexShrink: 1 }}>Your journey</Txt>
        <Pressable onPress={() => router.push('/tree' as never)} style={{ flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 34, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
          <Icon name="target" size={14} color={colors.accentLight} /><Txt v="bodyS" numberOfLines={1}>Skill tree</Txt>
        </Pressable>
      </Row>

      {/* Beginner marks: goals to unlock, hidden once all six are earned */}
      <StarterMarks compact />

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
            <View style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={path.icon} size={28} color={colors.bgBase} />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Txt v="hudS" color={color} numberOfLines={1}>{path.mission.toUpperCase()}</Txt>
              <Txt v="headingL" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{path.name} · Level {path.level}</Txt>
              <Txt v="bodyS" color={colors.textSecondary} numberOfLines={2}>{path.blurb}</Txt>
            </View>
          </LinearGradient>
        </View>

        <View style={{ alignItems: 'center', paddingTop: 18 }}>
          {path.nodes.map((n, i) => {
            const got = path.xp > 0 && path.level >= n.level;
            const current = i === currentIdx;
            const off = OFFSETS[(i * 2) % OFFSETS.length] * 0.8;
            const prevOff = OFFSETS[((i - 1) * 2 + OFFSETS.length) % OFFSETS.length] * 0.8;
            const won = !!run?.wonAt;
            return (
              <View key={n.level} style={{ alignItems: 'center' }}>
                {i > 0 && !(i === 2 && boss) && <Trail from={prevOff} to={off} color={color} walked={got || current} />}
                <View style={{ alignItems: 'center', gap: 4, transform: [{ translateX: off }] }}>
                  <Node icon={path.icon} color={color} state={got ? 'done' : current ? 'current' : 'locked'} size={got || current ? 72 : 56} label={`${n.title}, level ${n.level}`} onPress={current || got ? () => router.push(`/tree/${path.id}` as never) : undefined} />
                  <Txt v="bodyMStrong" numberOfLines={1} center style={{ maxWidth: 180, marginTop: 6 }} color={got || current ? colors.textPrimary : colors.textTertiary}>{n.title}</Txt>
                  {current && <HereTag color={color} />}
                  <Txt v="caption" color={colors.textTertiary} center numberOfLines={2} style={{ maxWidth: 170 }}>{got ? n.meaning : current ? `${path.toNext} XP to go · ${practice.length} practice habit${practice.length === 1 ? '' : 's'}` : `Level ${n.level}`}</Txt>
                </View>
                {i === 1 && boss && (
                  <>
                    <Trail from={off} to={0} color={won ? color : colors.danger} walked={!!run} />
                    <Pressable accessibilityRole="button" accessibilityLabel={`Boss: ${boss.name}`} onPress={() => { tap(); router.push(`/boss/${boss.id}` as never); }} style={{ alignItems: 'center', gap: 4 }}>
                      {/* A 45° turned square needs ~1.42x its size: this box keeps its corners off the label */}
                      <View style={{ width: 106, height: 106, alignItems: 'center', justifyContent: 'center' }}>
                        <View style={{ width: 70, height: 70, borderRadius: 20, transform: [{ rotate: '45deg' }], backgroundColor: won ? color : tint(colors.danger, 0.12), borderWidth: 2, borderBottomWidth: 5, borderColor: won ? color : tint(colors.danger, 0.7), alignItems: 'center', justifyContent: 'center' }}>
                          <View style={{ transform: [{ rotate: '-45deg' }] }}><Icon name={won ? 'check' : 'swords'} size={28} color={won ? colors.bgBase : colors.danger} /></View>
                        </View>
                      </View>
                      <Txt v="hudS" color={won ? color : colors.danger}>{won ? 'BOSS DEFEATED' : 'BOSS'}</Txt>
                      <Txt v="bodyMStrong" numberOfLines={1} center style={{ maxWidth: 240 }}>{boss.name}</Txt>
                      {!won && bp && (
                        <View style={{ width: 120, height: 6, borderRadius: 3, backgroundColor: colors.bgRaised, overflow: 'hidden', marginTop: 2 }}>
                          <View style={{ width: `${Math.round(bp.hp * 100)}%`, height: 6, backgroundColor: colors.danger }} />
                        </View>
                      )}
                      <Txt v="caption" color={colors.textTertiary}>{won ? 'Trophy earned' : bp ? `${Math.round(bp.hp * 100)}% health left` : 'Tap to start the fight'}</Txt>
                    </Pressable>
                    <Trail from={0} to={OFFSETS[((i + 1) * 2) % OFFSETS.length] * 0.8} color={color} walked={won} />
                  </>
                )}
              </View>
            );
          })}
        </View>
      </Animated.View>

      {/* Build good habits, break bad ones */}
      <Card onPress={() => router.push('/break' as never)}>
        <Row>
          <Icon name="shield" size={22} color={colors.accent} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt v="headingS">Break Bad Habits</Txt>
            <Txt v="bodyS" color={colors.textSecondary}>{breakLine}</Txt>
          </View>
          <Icon name="chevR" size={18} color={colors.textTertiary} />
        </Row>
      </Card>

      {/* Today's quest */}
      <SectionHeader title="Today’s quest" action={missions.length ? `${doneCount}/${missions.length}` : undefined} />
      {missions.length > 0 ? (
        <View style={{ alignItems: 'center', paddingVertical: 4 }}>
          <View style={{ width: '100%', height: 6, borderRadius: 3, backgroundColor: colors.bgRaised, overflow: 'hidden', marginBottom: 18 }}>
            <View style={{ width: `${(doneCount / missions.length) * 100}%`, height: 6, borderRadius: 3, backgroundColor: colors.accent }} />
          </View>
          {missions.map((h: Habit, i) => {
            const c = pathColors[pathOfHabit(h)];
            const state: NodeState = isDone(s, h.id, today) ? 'done' : h === next ? 'current' : 'open';
            const off = OFFSETS[i % OFFSETS.length];
            return (
              <View key={h.id} style={{ alignItems: 'center' }}>
                {i > 0 && <Trail from={OFFSETS[(i - 1) % OFFSETS.length]} to={off} color={c} walked={isDone(s, missions[i - 1].id, today)} />}
                <View style={{ alignItems: 'center', gap: 4, transform: [{ translateX: off }] }}>
                  <Node icon={h.icon} color={c} state={state} size={state === 'current' ? 72 : 64} label={h.title} onPress={() => router.push(`/mission/${h.id}` as never)} />
                  <Txt v="bodyS" numberOfLines={2} color={state === 'current' ? colors.textPrimary : colors.textSecondary} center style={{ maxWidth: 150, marginTop: 6, fontFamily: state === 'current' ? fonts.semibold : fonts.medium }}>{h.title}</Txt>
                  {state === 'current' && <HereTag color={c} text="NEXT UP" />}
                </View>
              </View>
            );
          })}
          <Trail from={OFFSETS[(missions.length - 1) % OFFSETS.length]} to={0} color={colors.accent} walked={chestOpen} />
          <Animated.View style={[{ alignItems: 'center', gap: 6 }, chest]}>
            <View style={{ width: 68, height: 60, borderRadius: 18, backgroundColor: chestOpen ? colors.accent : colors.bgSurface, borderWidth: chestOpen ? 2 : 1, borderBottomWidth: chestOpen ? 5 : 2, borderColor: chestOpen ? colors.accent : colors.borderStrong, borderBottomColor: chestOpen ? tint('#000000', 0.35) : colors.borderStrong, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={chestOpen ? 'crown' : 'lock'} size={26} color={chestOpen ? colors.bgBase : colors.textTertiary} />
            </View>
            <Txt v="hudS" color={chestOpen ? colors.textPrimary : colors.textTertiary}>{chestOpen ? 'DAY COMPLETE' : 'DAILY REWARD'}</Txt>
            <Txt v="caption" color={colors.textTertiary}>{chestOpen ? 'Every mission done today.' : 'Finish every mission to open it.'}</Txt>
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
