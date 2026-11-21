import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Icon } from '@/components/icon';
import { MissionCard } from '@/components/mission';
import { ProgressBar } from '@/components/rpg';
import { Button, Card, Empty, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { pathOfHabit, pathStats, type PathId } from '@/data/paths';
import { dateKey } from '@/lib/dates';
import { isDone, useApp } from '@/store/app';
import { colors, glow } from '@/theme';

/** One skill path as a progression map: nodes unlock as the path levels up from real XP. */
export default function PathDetail() {
  const { id } = useLocalSearchParams<{ id: PathId }>();
  const s = useApp();
  const p = pathStats(s).find((x) => x.id === id);
  if (!p) return <Screen><TopBar /><Empty icon="target" title="Path not found" body="Pick a path from the skill tree." /></Screen>;
  const today = dateKey();
  const missions = s.habits.filter((h) => pathOfHabit(h) === p.id);

  return (
    <Screen>
      <TopBar title="" />
      <Row>
        <View style={[{ width: 56, height: 56, borderRadius: 18, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }, p.xp > 0 && glow]}><Icon name={p.icon} size={28} color={colors.accentLight} /></View>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="hudS" color={colors.accentLight}>SKILL PATH{p.private ? ' · PRIVATE' : ''}</Txt>
          <Txt v="poster">{p.name.toUpperCase()}</Txt>
        </View>
      </Row>
      <Txt v="bodyM" color={colors.textSecondary}>{p.blurb}</Txt>
      <Card>
        <Row between><Txt v="headingS">Level {p.level}</Txt><Txt v="hudS" color={colors.textSecondary}>{p.max ? 'MAX' : `${p.toNext.toLocaleString('en-US')} XP TO LV ${p.level + 1}`}</Txt></Row>
        <ProgressBar progress={p.progress} height={8} />
        <Txt v="bodyS" color={colors.textTertiary}>{p.xp.toLocaleString('en-US')} XP earned in this path from real missions.</Txt>
      </Card>

      <SectionHeader title="Progression map" />
      <View>
        {p.nodes.map((n, i) => {
          const got = p.xp > 0 && p.level >= n.level;
          const nextUp = !got && (i === 0 || (p.xp > 0 && p.level >= p.nodes[i - 1].level));
          return (
            <Row key={n.level} gap={14} style={{ alignItems: 'stretch' }}>
              <View style={{ width: 36, alignItems: 'center' }}>
                <View style={[{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: got ? colors.accent : colors.bgElevated, borderWidth: nextUp ? 1.5 : 0, borderColor: colors.accentLight }, got && glow]}>
                  <Icon name={got ? 'check' : 'lock'} size={16} color={got ? colors.textOnAccent : colors.textTertiary} strokeWidth={got ? 3 : 2} />
                </View>
                {i < p.nodes.length - 1 && <View style={{ flex: 1, width: 2, minHeight: 28, backgroundColor: got ? colors.accent : colors.bgRaised }} />}
              </View>
              <View style={{ flex: 1, paddingBottom: 18, gap: 2 }}>
                <Txt v="hudS" color={got ? colors.accentLight : colors.textTertiary}>LEVEL {n.level}</Txt>
                <Txt v="headingS" color={got ? colors.textPrimary : colors.textSecondary}>{n.title}</Txt>
                <Txt v="bodyS" color={colors.textTertiary}>{n.meaning}</Txt>
              </View>
            </Row>
          );
        })}
      </View>

      <SectionHeader title="Missions in this path" />
      {missions.length ? (
        <View style={{ gap: 8 }}>{missions.map((h) => <MissionCard key={h.id} habit={h} done={isDone(s, h.id, today)} at={s.completedAt[`${h.id}:${today}`]} />)}</View>
      ) : (
        <Card><Txt v="bodyM" color={colors.textSecondary}>No missions train this path yet.</Txt></Card>
      )}
      <Button label="Add a mission to this path" kind="secondary" icon="plus" onPress={() => router.push('/habit/new')} />
    </Screen>
  );
}
