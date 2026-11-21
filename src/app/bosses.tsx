import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ProgressBar } from '@/components/rpg';
import { Row, Screen, SectionHeader, tap, TopBar, Txt } from '@/components/ui';
import { BOSSES } from '@/data/bosses';
import { bossProgress } from '@/lib/boss';
import { useApp } from '@/store/app';
import { colors, radius } from '@/theme';

/** Boss challenges: big real goals with stages. Active fights first, then ones to take on. */
export default function Bosses() {
  const s = useApp();
  const active = BOSSES.filter((b) => s.bosses[b.id] && !s.bosses[b.id].wonAt);
  const beaten = BOSSES.filter((b) => s.bosses[b.id]?.wonAt);
  const open = BOSSES.filter((b) => !s.bosses[b.id]);
  const row = (id: string) => {
    const b = BOSSES.find((x) => x.id === id)!;
    const run = s.bosses[id];
    const p = run ? bossProgress(id, run, s) : null;
    return (
      <Pressable key={id} accessibilityRole="button" onPress={() => { tap(); router.push(`/boss/${id}` as never); }}
        style={({ pressed }) => ({ padding: 14, gap: 10, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: run && !run.wonAt ? colors.accent : colors.glassBorder, opacity: pressed ? 0.85 : 1 })}>
        <Row>
          <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: run?.wonAt ? colors.accent : colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={run?.wonAt ? 'check' : b.icon} size={22} color={run?.wonAt ? colors.textOnAccent : colors.accentLight} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt v="hudS" color={colors.accentLight}>{run?.wonAt ? 'DEFEATED' : run ? `DAY ${p!.day} OF ${b.days}` : `BOSS · ${b.days} DAYS`}</Txt>
            <Txt v="headingS">{b.name}</Txt>
            <Txt v="bodyS" color={colors.textTertiary} numberOfLines={1}>{b.objective}</Txt>
          </View>
          <Icon name="chevR" size={16} color={colors.textTertiary} />
        </Row>
        {p && !run!.wonAt && <ProgressBar progress={p.pct} height={6} />}
      </Pressable>
    );
  };
  return (
    <Screen>
      <TopBar title="Boss challenges" />
      <Txt v="bodyM" color={colors.textSecondary}>Big real goals, fought in stages. Missed days never reset a fight, and no boss rewards overtraining or less sleep.</Txt>
      {active.length > 0 && <><SectionHeader title="Active fights" /><View style={{ gap: 8 }}>{active.map((b) => row(b.id))}</View></>}
      {open.length > 0 && <><SectionHeader title="Take on a boss" /><View style={{ gap: 8 }}>{open.map((b) => row(b.id))}</View></>}
      {beaten.length > 0 && <><SectionHeader title="Defeated" /><View style={{ gap: 8 }}>{beaten.map((b) => row(b.id))}</View></>}
    </Screen>
  );
}
