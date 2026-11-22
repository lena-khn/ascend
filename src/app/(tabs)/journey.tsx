import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { Companion } from '@/components/companion';
import { Icon, type IconName } from '@/components/icon';
import { Card, Row, Screen, SectionHeader, tap, Txt } from '@/components/ui';
import { BOSSES } from '@/data/bosses';
import { pathOfHabit, pathStats, type PathId } from '@/data/paths';
import { NEXT_LEVEL, suggestions, todaysMissions } from '@/lib/adapt';
import { bossProgress } from '@/lib/boss';
import { dateKey } from '@/lib/dates';
import { isDone, useApp, type Habit } from '@/store/app';
import { colors, pathColors, radius, tint } from '@/theme';

const OFFSETS = [0, 56, 84, 56, 0, -56, -84, -56]; // the winding path, Duolingo-style

/** A round journey node. Done = filled with a check; current = gently pulsing; locked = grey. */
function Node({ icon, color, state, size = 72, label, onPress }: { icon: IconName; color: string; state: 'done' | 'current' | 'open' | 'locked'; size?: number; label: string; onPress?: () => void }) {
  const reduce = useReducedMotion();
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (state !== 'current' || reduce) return;
    pulse.value = withRepeat(withSequence(withTiming(1.07, { duration: 700 }), withTiming(1, { duration: 700 })), -1, false);
  }, [pulse, state, reduce]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  const bg = state === 'done' ? color : state === 'locked' ? colors.bgElevated : tint(color, 0.22);
  return (
    <Animated.View style={st}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}${state === 'done' ? ', done' : state === 'locked' ? ', locked' : ''}`} disabled={!onPress} onPress={() => { tap(); onPress?.(); }}
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, borderWidth: 3, borderColor: state === 'locked' ? colors.borderStrong : color, borderBottomWidth: 7, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={state === 'done' ? 'check' : state === 'locked' ? 'lock' : icon} size={size * 0.4} color={state === 'done' ? colors.bgBase : state === 'locked' ? colors.textTertiary : color} strokeWidth={state === 'done' ? 3 : 2} />
      </Pressable>
    </Animated.View>
  );
}

/**
 * The journey: today's missions as a winding path you walk step by step, then the long road
 * of one skill path, with milestones, practice missions and a boss.
 */
export default function Journey() {
  const s = useApp();
  const today = dateKey();
  const plan = useMemo(() => todaysMissions(s), [s]);
  const missions = [...plan.main];
  const next = missions.find((h) => !isDone(s, h.id, today));
  const paths = pathStats(s);
  const mine = paths.filter((p) => s.habits.some((h) => pathOfHabit(h) === p.id) || p.xp > 0);
  const [sel, setSel] = useState<PathId | null>(null);
  const path = paths.find((p) => p.id === (sel ?? mine[0]?.id)) ?? paths[0];
  const color = pathColors[path.id];
  const practice = s.habits.filter((h) => pathOfHabit(h) === path.id);
  const boss = BOSSES.find((b) => b.path === path.id);
  const run = boss ? s.bosses[boss.id] : undefined;
  const bp = boss && run ? bossProgress(boss.id, run, s) : null;
  const tips = suggestions(s);

  return (
    <Screen tabs>
      <Txt v="displayM">Your journey</Txt>

      {/* Today */}
      {missions.length > 0 ? (
        <View style={{ alignItems: 'center', gap: 18, paddingVertical: 8 }}>
          <Txt v="hudS" color={colors.textSecondary}>TODAY · {missions.filter((h) => isDone(s, h.id, today)).length}/{missions.length}</Txt>
          {missions.map((h: Habit, i) => {
            const c = pathColors[pathOfHabit(h)];
            const state = isDone(s, h.id, today) ? 'done' : h === next ? 'current' : 'open';
            return (
              <View key={h.id} style={{ alignItems: 'center', gap: 6, transform: [{ translateX: OFFSETS[i % OFFSETS.length] }] }}>
                <Node icon={h.icon} color={c} state={state} label={h.title} onPress={() => router.push(`/mission/${h.id}` as never)} />
                <Txt v="bodyS" color={state === 'current' ? colors.textPrimary : colors.textSecondary} center style={{ maxWidth: 140 }}>{h.title}</Txt>
              </View>
            );
          })}
          <View style={{ alignItems: 'center', gap: 6 }}>
            <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: next ? colors.bgElevated : tint(colors.legendary, 0.2), borderWidth: 2, borderColor: next ? colors.borderStrong : colors.legendary, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="star" size={28} color={next ? colors.textTertiary : colors.legendary} />
            </View>
            <Txt v="bodyS" color={colors.textSecondary}>{next ? 'Day complete reward' : 'Day complete!'}</Txt>
          </View>
        </View>
      ) : (
        <Card><Txt v="bodyM" color={colors.textSecondary}>No missions today. Rest is part of the journey.</Txt></Card>
      )}

      {plan.more.length > 0 && (
        <Card onPress={() => router.push('/quests')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Icon name="plus" size={18} color={colors.accentLight} />
          <Txt v="bodyM" style={{ flex: 1 }}>{plan.more.length} optional mission{plan.more.length > 1 ? 's' : ''} if you have time</Txt>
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

      {/* The long road of one skill path */}
      <SectionHeader title="Skill paths" action="All" onAction={() => router.push('/tree' as never)} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
        {(mine.length ? mine : paths.slice(0, 4)).map((p) => (
          <Pressable key={p.id} onPress={() => { tap(); setSel(p.id); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, borderColor: p.id === path.id ? pathColors[p.id] : colors.glassBorder, backgroundColor: p.id === path.id ? tint(pathColors[p.id], 0.18) : colors.glassCard }}>
            <Icon name={p.icon} size={14} color={pathColors[p.id]} />
            <Txt v="bodyS" color={p.id === path.id ? colors.textPrimary : colors.textSecondary}>{p.name} · {p.level}</Txt>
          </Pressable>
        ))}
      </ScrollView>

      <View style={{ alignItems: 'center', gap: 16, paddingVertical: 8 }}>
        {path.nodes.map((n, i) => {
          const got = path.xp > 0 && path.level >= n.level;
          const current = !got && (i === 0 || (path.xp > 0 && path.level >= path.nodes[i - 1].level));
          return (
            <View key={n.level} style={{ alignItems: 'center', gap: 6, transform: [{ translateX: OFFSETS[(i * 2) % OFFSETS.length] * 0.8 }] }}>
              <Node icon={path.icon} color={color} state={got ? 'done' : current ? 'current' : 'locked'} size={got || current ? 72 : 60} label={`${n.title}, level ${n.level}`} onPress={current || got ? () => router.push(`/tree/${path.id}` as never) : undefined} />
              <Txt v="bodyMStrong" color={got || current ? colors.textPrimary : colors.textTertiary}>{n.title}</Txt>
              <Txt v="caption" color={colors.textTertiary}>{got ? n.meaning : current ? `${path.toNext} XP to go · ${practice.length} practice mission${practice.length === 1 ? '' : 's'}` : `Level ${n.level}`}</Txt>
              {i === 1 && boss && (
                <Pressable onPress={() => router.push(`/boss/${boss.id}` as never)} style={{ marginTop: 10, alignItems: 'center', gap: 6 }}>
                  <View style={{ width: 78, height: 78, borderRadius: 22, transform: [{ rotate: '45deg' }], backgroundColor: run?.wonAt ? color : tint(colors.danger, 0.18), borderWidth: 3, borderColor: run?.wonAt ? color : colors.danger, alignItems: 'center', justifyContent: 'center' }}>
                    <View style={{ transform: [{ rotate: '-45deg' }] }}><Icon name={run?.wonAt ? 'check' : 'swords'} size={30} color={run?.wonAt ? colors.bgBase : colors.danger} /></View>
                  </View>
                  <Txt v="bodyMStrong">{boss.name}</Txt>
                  <Txt v="caption" color={colors.textTertiary}>{run?.wonAt ? 'Defeated' : bp ? `Boss fight · ${Math.round(bp.hp * 100)}% health left` : 'Boss challenge · tap to fight'}</Txt>
                </Pressable>
              )}
            </View>
          );
        })}
      </View>

      {/* Everything else, one tap away */}
      <SectionHeader title="More" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>
        {([
          { icon: 'flag', label: 'Quest log', href: '/quests' },
          { icon: 'calendar', label: 'Mission board', href: '/planner' },
          { icon: 'swords', label: 'Bosses', href: '/bosses' },
          { icon: 'target', label: 'Goals', href: '/goals' },
          { icon: 'dumbbell', label: 'Training', href: '/training' },
          { icon: 'book', label: 'Reading', href: '/reading' },
          { icon: 'smile', label: 'Glow-up', href: '/glowup' },
          { icon: 'sparkles', label: 'Game Master', href: '/coach' },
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
