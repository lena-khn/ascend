import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { Icon } from '@/components/icon';
import { ProgressBar } from '@/components/rpg';
import { Button, Card, Empty, Row, Screen, SectionHeader, success, TopBar, Txt } from '@/components/ui';
import { bossById } from '@/data/bosses';
import { COSMETICS } from '@/data/cosmetics';
import { bossProgress } from '@/lib/boss';
import { dateKey, prettyDate } from '@/lib/dates';
import { useApp } from '@/store/app';
import { colors, glow, radius } from '@/theme';

/** One boss fight: objective, health bar, stages, today's objective and the reward. */
export default function BossDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useApp();
  const b = bossById(id);
  const run = id ? s.bosses[id] : undefined;
  const p = b && run ? bossProgress(b.id, run, s) : null;
  const { claimBoss } = s;
  // A boss is defeated by the user's real history; claim it as soon as the history says so.
  useEffect(() => { if (b && p?.beaten && run && !run.wonAt) { success(); claimBoss(b.id, b.rewardXp, b.name); } }, [b, p?.beaten, run, claimBoss]);
  if (!b) return <Screen><TopBar /><Empty icon="swords" title="Boss not found" body="Pick one from the list." /></Screen>;
  const reward = COSMETICS.find((c) => c.id === b.reward);

  const footer = !run ? <Button label="Accept the challenge" onPress={() => { success(); s.startBoss(b.id); }} />
    : run.wonAt ? <Button label="See your character" onPress={() => router.push('/character')} />
      : b.check === 'manual' ? <Button label={`I passed: ${b.stages[Math.min(run.stage, b.stages.length - 1)]}`} onPress={() => s.passBossStage(b.id)} />
        : p?.todayDone ? <Button label="Today’s hit landed ✓" kind="secondary" />
          : <Button label="Start today’s objective" onPress={() => router.push(b.check === 'workout' ? '/workout' : b.check === 'focus' ? '/timer?mode=focus' : b.check === 'reading' ? '/reading' : '/')} />;

  return (
    <Screen footer={footer}>
      <TopBar title="" />
      <View style={{ borderRadius: radius.xxl, overflow: 'hidden', borderWidth: 1, borderColor: colors.glassBorder }}>
        <LinearGradient colors={[colors.heroTop, colors.heroMid, colors.bgBase]} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={{ padding: 18, gap: 14 }}>
          <Row>
            <View style={[{ width: 56, height: 56, borderRadius: 18, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }, glow]}><Icon name={b.icon} size={28} color={colors.accentLight} /></View>
            <View style={{ flex: 1 }}>
              <Txt v="hudS" color={colors.accentLight}>{run?.wonAt ? 'DEFEATED' : 'BOSS CHALLENGE'}</Txt>
              <Txt v="poster" style={{ fontSize: 22, lineHeight: 26 }}>{b.name.toUpperCase()}</Txt>
            </View>
          </Row>
          <Txt v="bodyM" color={colors.textSecondary}>{b.objective}</Txt>
          {p && (
            <View style={{ gap: 6 }}>
              <Row between><Txt v="hudS" color={colors.textSecondary}>BOSS HEALTH</Txt><Txt v="hudS">{Math.round(p.hp * 100)}%</Txt></Row>
              <ProgressBar progress={p.hp} height={10} color={colors.danger} />
              <Txt v="bodyS" color={colors.textTertiary}>{b.check === 'manual' ? `${p.won} of ${b.target} stages passed` : `${p.won} of ${b.target} winning days · day ${p.day} of ${b.days}${p.left ? ` · ${p.left} days left` : ''}`}</Txt>
            </View>
          )}
        </LinearGradient>
      </View>

      {p?.expired && <Card><Txt v="bodyM" color={colors.textSecondary}>This fight’s window ended before the boss fell. No shame — start a fresh attempt whenever you’re ready.</Txt><Button label="Try again" kind="secondary" onPress={() => s.startBoss(b.id)} /></Card>}

      <Card style={{ gap: 6 }}>
        <Txt v="hudS" color={colors.accentLight}>DAILY OBJECTIVE</Txt>
        <Txt v="bodyM">{b.daily}</Txt>
        {run && !run.wonAt && b.check !== 'manual' && <Row gap={8}><Icon name={p?.todayDone ? 'check' : 'clock'} size={14} color={p?.todayDone ? colors.accentLight : colors.textTertiary} /><Txt v="bodyS" color={colors.textSecondary}>{p?.todayDone ? 'Done today — it counts.' : 'Not done yet today.'}</Txt></Row>}
      </Card>

      <SectionHeader title="Stages" />
      <View style={{ gap: 8 }}>
        {b.stages.map((st, i) => {
          const done = !!run && (run.wonAt ? true : p ? (b.check === 'manual' ? i < run.stage : i < p.stage) : false);
          const now = !!run && !run.wonAt && p?.stage === i && !done;
          return (
            <Row key={st} gap={12} style={{ padding: 12, borderRadius: radius.lg, backgroundColor: now ? colors.accentSoft : colors.glassCard, borderWidth: 1, borderColor: now ? colors.accent : colors.glassBorder }}>
              <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? colors.accent : colors.bgElevated }}>
                {done ? <Icon name="check" size={14} color={colors.textOnAccent} strokeWidth={3} /> : <Txt v="caption">{i + 1}</Txt>}
              </View>
              <Txt v="bodyM" style={{ flex: 1 }} color={done ? colors.textSecondary : colors.textPrimary}>{st}</Txt>
              {now && <Txt v="hudS" color={colors.accentLight}>NOW</Txt>}
            </Row>
          );
        })}
      </View>

      <SectionHeader title="Reward" />
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Icon name="crown" size={22} color={colors.accentLight} />
        <View style={{ flex: 1 }}>
          <Txt v="headingS">{reward?.name ?? 'Special reward'} {reward ? `(${reward.kind})` : ''}</Txt>
          <Txt v="bodyS" color={colors.textSecondary}>+{b.rewardXp} XP · Boss Slayer achievement</Txt>
        </View>
      </Card>
      <Txt v="caption" color={colors.textTertiary}>{b.safety}</Txt>
      {run && !run.wonAt && <Button label="Retreat from this fight" kind="ghost" onPress={() => { s.quitBoss(b.id); router.back(); }} />}
      {run?.wonAt && <Txt v="caption" color={colors.textTertiary} center>Defeated {prettyDate(dateKey(new Date(run.wonAt)))}</Txt>}
    </Screen>
  );
}
