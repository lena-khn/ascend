import { router } from 'expo-router';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Icon } from '@/components/icon';
import { Button, Card, Emblem, Orb, Row, Screen, Txt } from '@/components/ui';
import { markOnce } from '@/lib/journey-metrics';
import { useAuth } from '@/lib/session';
import { useApp } from '@/store/app';
import { AREAS, areasFromGoals, useDraft } from '@/store/onboarding';
import { colors, radius } from '@/theme';
import { duration, easing } from '@/theme/motion';
import { track } from '@/lib/telemetry';

/** "Your journey starts now": goals, level, first missions, daily time — then straight into the app. */
export default function Start() {
  const d = useDraft();
  const s = useApp();
  const auth = useAuth();
  const plan = s.plan;
  if (!plan) { router.replace('/about'); return null; }
  const sections = plan.sections.filter((x) => x.status === 'accepted');
  const missions = sections.flatMap((x) => x.actions).sort((a, b) => a.time.localeCompare(b.time)).slice(0, 3);
  const minutes = sections.reduce((a, x) => a + x.minutesPerDay, 0);
  const areas = areasFromGoals(d.goals).map((id) => AREAS.find((a) => a.id === id)!.label);
  const level = d.fitness.level.charAt(0).toUpperCase() + d.fitness.level.slice(1);
  const meta = auth.user?.user_metadata as { name?: string; full_name?: string } | undefined;
  const name = d.name.trim() || meta?.name || meta?.full_name?.split(' ')[0] || 'Friend';

  const begin = () => {
    s.applyPlan();
    // Onboarding is complete: the only place this flag is set. Plans never touch it.
    s.setProfile({ name, areas: d.goals, faith: d.faith, minutes: d.minutes, onboarded: true });
    markOnce('onboardedAt');
    track('onboarding_done');
    router.replace('/');
  };

  const enter = (i: number) => FadeInDown.delay(120 * i).duration(duration.slow).easing(easing.enter);
  return (
    <Screen orbs={<Orb size={460} color="#FFFFFF" opacity={0.07} style={{ left: 40, top: -140 }} />} footer={<Button label="Start my journey" onPress={begin} />}>
      <Animated.View entering={enter(0)} style={{ alignItems: 'center', gap: 14, marginTop: 12 }}>
        <Emblem size={64} />
        <Txt v="displayM" center>Your journey starts now.</Txt>
      </Animated.View>

      <Animated.View entering={enter(1)}>
        <Row gap={10}>
          {[[level, 'Level'], [`${Math.min(minutes || d.minutes, 120)} min`, 'Per day'], [String(areas.length), areas.length === 1 ? 'Goal' : 'Goals']].map(([v, k]) => (
            <Card key={k} style={{ flex: 1, alignItems: 'center', paddingVertical: 14, gap: 2 }}><Txt v="headingS">{v}</Txt><Txt v="caption" color={colors.textTertiary}>{k}</Txt></Card>
          ))}
        </Row>
      </Animated.View>

      <Animated.View entering={enter(2)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {areas.map((a) => <View key={a} style={{ paddingHorizontal: 12, height: 32, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.bgElevated }}><Txt v="bodyS">{a}</Txt></View>)}
      </Animated.View>

      <Animated.View entering={enter(3)} style={{ gap: 10 }}>
        <Txt v="headingS">Your first missions</Txt>
        {missions.map((m) => (
          <Card key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}>
            <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}><Icon name={m.icon} size={20} color={colors.accentLight} /></View>
            <View style={{ flex: 1 }}><Txt v="bodyMStrong">{m.title}</Txt><Txt v="caption" color={colors.textTertiary}>{m.minutes} min · +{m.xp} XP</Txt></View>
          </Card>
        ))}
      </Animated.View>
      <Txt v="caption" color={colors.textTertiary} center>You can change anything later.</Txt>
    </Screen>
  );
}
