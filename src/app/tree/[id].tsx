import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { EmptyPanel } from '@/components/community/empty';
import { Icon, type IconName } from '@/components/icon';
import { MissionCard } from '@/components/mission';
import { Button, Empty, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { pathOfHabit, pathStats, type PathId } from '@/data/paths';
import { dateKey } from '@/lib/dates';
import { isDone, useApp } from '@/store/app';
import { colors, radius } from '@/theme';

const fmt = (n: number) => n.toLocaleString('en-US');

/** The path icon inside a ring that fills toward the next level. */
function LevelRing({ icon, progress, size = 112 }: { icon: IconName; progress: number; size?: number }) {
  const stroke = 6;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, progress));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.bgRaised} strokeWidth={stroke} fill="none" />
        {p > 0 && <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.accent} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${c * p} ${c}`} />}
      </Svg>
      <View style={{ width: size - 30, height: size - 30, borderRadius: size, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgElevated }}>
        <Icon name={icon} size={34} color={colors.textPrimary} />
      </View>
    </View>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1, minWidth: 0, alignItems: 'center', gap: 2 }}>
      <Txt v="hudM" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{value}</Txt>
      <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{label}</Txt>
    </View>
  );
}

/** One skill path as a progression map: nodes unlock as the path levels up from real XP. */
export default function PathDetail() {
  const { id } = useLocalSearchParams<{ id: PathId }>();
  const s = useApp();
  const p = pathStats(s).find((x) => x.id === id);
  if (!p) return <Screen><TopBar /><Empty icon="target" title="Path not found" body="Pick a path from the skill tree." /></Screen>;
  const today = dateKey();
  const missions = s.habits.filter((h) => pathOfHabit(h) === p.id);
  const unlocked = p.nodes.filter((n) => p.xp > 0 && p.level >= n.level).length;

  return (
    <Screen>
      <TopBar title="Skill path" />

      {/* Hero: ring + name + three numbers */}
      <View style={{ alignItems: 'center', gap: 14, paddingVertical: 20, paddingHorizontal: 16, borderRadius: radius.xxl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
        <LevelRing icon={p.icon} progress={p.max ? 1 : p.progress} />
        <View style={{ alignItems: 'center', gap: 4 }}>
          {p.private && <Txt v="bodyS" color={colors.textTertiary}>Private path</Txt>}
          <Txt v="poster" center numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{p.name}</Txt>
          <Txt v="bodyS" color={colors.textSecondary} center style={{ maxWidth: 320 }}>{p.blurb}</Txt>
        </View>
        <View style={{ flexDirection: 'row', alignSelf: 'stretch', paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.borderSubtle }}>
          <Stat value={`Lv ${p.level}`} label="Level" />
          <View style={{ width: 1, backgroundColor: colors.borderSubtle }} />
          <Stat value={fmt(p.xp)} label="XP earned" />
          <View style={{ width: 1, backgroundColor: colors.borderSubtle }} />
          <Stat value={p.max ? 'MAX' : fmt(p.toNext)} label={p.max ? 'Top level' : `XP to Lv ${p.level + 1}`} />
        </View>
      </View>

      <SectionHeader title="Progression map" action={`${unlocked}/${p.nodes.length}`} />
      <View>
        {p.nodes.map((n, i) => {
          const got = p.xp > 0 && p.level >= n.level;
          const nextUp = !got && (i === 0 || (p.xp > 0 && p.level >= p.nodes[i - 1].level));
          const last = i === p.nodes.length - 1;
          return (
            <Row key={n.level} gap={12} style={{ alignItems: 'stretch' }}>
              {/* Rail */}
              <View style={{ width: 36, alignItems: 'center' }}>
                <View style={{ width: 2, height: 14, backgroundColor: i === 0 ? 'transparent' : got || nextUp ? colors.accent : colors.bgRaised }} />
                <View style={[{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center',
                  backgroundColor: got ? colors.accent : nextUp ? colors.bgElevated : colors.bgSurface, borderWidth: got ? 0 : 1.5, borderColor: nextUp ? colors.accent : colors.borderStrong }]}>
                  {got ? <Icon name="check" size={16} color={colors.textOnAccent} strokeWidth={3} />
                    : nextUp ? <Txt v="bodyMStrong">{n.level}</Txt>
                    : <Icon name="lock" size={14} color={colors.textTertiary} />}
                </View>
                {!last && <View style={{ flex: 1, width: 2, backgroundColor: got ? colors.accent : colors.bgRaised }} />}
              </View>
              {/* Node card */}
              <View style={{ flex: 1, minWidth: 0, paddingBottom: last ? 0 : 10 }}>
                <View style={[{ gap: 3, padding: 14, borderRadius: radius.lg, borderWidth: 1,
                  borderColor: nextUp ? colors.accent : colors.glassBorder, backgroundColor: nextUp ? colors.accentSoft : colors.glassCard, opacity: got || nextUp ? 1 : 0.6 }]}>
                  <Row between>
                    <Txt v="bodyS" color={colors.textTertiary}>Level {n.level}</Txt>
                    {got ? <Txt v="bodyS" color={colors.textSecondary}>Unlocked</Txt> : nextUp ? <Txt v="bodyS" color={colors.textPrimary}>Next</Txt> : null}
                  </Row>
                  <Txt v="headingS" color={got || nextUp ? colors.textPrimary : colors.textSecondary} numberOfLines={1}>{n.title}</Txt>
                  <Txt v="bodyS" color={colors.textTertiary}>{n.meaning}</Txt>
                </View>
              </View>
            </Row>
          );
        })}
      </View>

      <SectionHeader title="Missions in this path" action={missions.length ? String(missions.length) : undefined} />
      {missions.length ? (
        <>
          <View style={{ gap: 8 }}>{missions.map((h) => <MissionCard key={h.id} habit={h} done={isDone(s, h.id, today)} at={s.completedAt[`${h.id}:${today}`]} />)}</View>
          <Button label="Add a mission to this path" kind="secondary" icon="plus" onPress={() => router.push('/habit/new')} />
        </>
      ) : (
        <EmptyPanel icon={p.icon} title="No missions yet" body={`Add a mission that trains ${p.name.toLowerCase()} — its XP levels up this path.`}
          primary={{ label: 'Add a mission', icon: 'plus', onPress: () => router.push('/habit/new') }} />
      )}
    </Screen>
  );
}
