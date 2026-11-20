import { router } from 'expo-router';
import { View } from 'react-native';

import { StepBar } from '@/components/onboarding';
import { LevelBadge, RankBadge } from '@/components/rpg';
import { Button, Card, IconTile, Orb, Row, Screen, Txt } from '@/components/ui';
import { PATHS, PRACTICES, STARTER_HABITS } from '@/data/content';
import { useApp } from '@/store/app';
import { useDraft } from '@/store/onboarding';
import { colors, pillarColors } from '@/theme';

export default function Plan() {
  const d = useDraft();
  const finish = useApp((s) => s.finishOnboarding);
  const setProfile = useApp((s) => s.setProfile);
  const picked = STARTER_HABITS.filter((_, i) => d.habitPicks[i]);
  const spiritual = d.areas.includes('spiritual') && d.faith ? PRACTICES[d.faith][0] : null;
  const pathNames = PATHS.filter((p) => d.paths.includes(p.id)).map((p) => p.name.replace('The ', '')).join(' + ') || 'Your own path';

  const items = [
    { time: d.wake, title: 'Wake up + glass of water', icon: 'sun' as const, color: pillarColors.wellness },
    { time: '07:00', title: 'Plan the day · 5 min', icon: 'calendar' as const, color: pillarColors.discipline },
    ...picked.map((h) => ({ time: h.time, title: h.title, icon: h.icon, color: pillarColors[h.pillar] })),
    ...(spiritual ? [{ time: '20:30', title: spiritual, icon: 'sparkles' as const, color: pillarColors.spirit }] : []),
  ].sort((a, b) => a.time.localeCompare(b.time));

  const start = () => {
    setProfile({ name: d.name.trim() || 'Friend', areas: d.areas, faith: d.faith, paths: d.paths, minutes: d.minutes, bestTimes: d.bestTimes, wake: d.wake, sleep: d.sleep });
    finish([
      ...picked.map((h) => ({ title: h.title, pillar: h.pillar, icon: h.icon, difficulty: h.difficulty, days: h.days, time: h.time, kind: 'build' as const, why: h.why })),
      ...(spiritual ? [{ title: spiritual, pillar: 'spirit' as const, icon: 'sparkles' as const, difficulty: 'easy' as const, days: [0, 1, 2, 3, 4, 5, 6], time: '20:30', kind: 'build' as const, private: true }] : []),
    ]);
    router.replace('/');
  };

  return (
    <Screen orbs={<Orb size={420} color={colors.accent} opacity={0.35} style={{ left: 60, top: -140 }} />} footer={<Button label="Start day 1" onPress={start} />}>
      <StepBar step={6} />
      <View style={{ gap: 8 }}>
        <Txt v="displayM">Your plan is ready{d.name ? `, ${d.name.trim()}` : ''}</Txt>
        <Txt v="bodyM" color={colors.textSecondary}>{pathNames} · {d.minutes} min a day · {picked.length} habits</Txt>
      </View>
      <Card>
        <Row gap={14}>
          <LevelBadge level={1} />
          <View style={{ flex: 1, gap: 6 }}>
            <RankBadge name="Beginner" />
            <Txt v="bodyS" color={colors.textSecondary}>500 XP to Rookie. Beginner Camp is open now.</Txt>
          </View>
        </Row>
      </Card>
      <Card style={{ gap: 4 }}>
        <Txt v="headingM" style={{ marginBottom: 6 }}>Your daily routine</Txt>
        {items.map((it) => (
          <Row key={it.title} style={{ paddingVertical: 8 }}>
            <Txt v="hudS" color={colors.textTertiary} style={{ width: 52 }}>{it.time}</Txt>
            <IconTile icon={it.icon} color={it.color} size={30} />
            <Txt v="bodyM" style={{ flex: 1 }}>{it.title}</Txt>
          </Row>
        ))}
      </Card>
    </Screen>
  );
}
