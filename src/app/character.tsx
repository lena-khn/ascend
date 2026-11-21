import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { CharacterCard, useCharacter } from '@/components/character';
import { Icon } from '@/components/icon';
import { ProgressBar } from '@/components/rpg';
import { Card, Row, Screen, SectionHeader, tap, TopBar, Txt } from '@/components/ui';
import { bossById } from '@/data/bosses';
import { ACHIEVEMENTS } from '@/data/content';
import { COSMETICS, isUnlocked, unlockText, type CosmeticKind } from '@/data/cosmetics';
import { RANKS } from '@/lib/xp';
import { colors, radius } from '@/theme';

const KINDS: { id: CosmeticKind; label: string; key: 'frame' | 'background' | 'effect' | 'title' }[] = [
  { id: 'title', label: 'Title', key: 'title' },
  { id: 'frame', label: 'Frame', key: 'frame' },
  { id: 'background', label: 'Background', key: 'background' },
  { id: 'effect', label: 'Effect', key: 'effect' },
];

/** Your character: the crest card, what you've earned to wear, your attributes and records. */
export default function Character() {
  const c = useCharacter();
  const s = c.s;
  const [kind, setKind] = useState<CosmeticKind>('title');
  const ctx = {
    level: c.lv.level, rankIndex: c.rk.index, topPathLevel: Math.max(1, ...c.paths.filter((p) => p.xp > 0).map((p) => p.level)),
    bosses: Object.entries(s.bosses).filter(([, r]) => r.wonAt).map(([id]) => id), achievements: Object.keys(s.achievements).length,
  };
  const key = KINDS.find((k) => k.id === kind)!.key;
  const missionsDone = Object.values(s.completions).reduce((a, l) => a + l.length, 0);
  const goalsDone = s.goals.filter((g) => g.completedAt).length;

  return (
    <Screen>
      <TopBar title="Character" />
      <CharacterCard />

      <Row gap={10}>
        {[[String(missionsDone), 'Missions'], [String(ctx.achievements), 'Achievements'], [String(ctx.bosses.length), 'Bosses'], [String(goalsDone), 'Main quests']].map(([v, l]) => (
          <View key={l} style={{ flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: radius.lg, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
            <Txt v="hudM">{v}</Txt><Txt v="caption" color={colors.textTertiary}>{l}</Txt>
          </View>
        ))}
      </Row>

      <SectionHeader title="Customize" />
      <View style={{ flexDirection: 'row', padding: 4, borderRadius: radius.pill, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
        {KINDS.map((k) => (
          <Pressable key={k.id} accessibilityRole="tab" accessibilityState={{ selected: kind === k.id }} onPress={() => { tap(); setKind(k.id); }}
            style={{ flex: 1, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: kind === k.id ? colors.accent : 'transparent' }}>
            <Txt v="bodyS" color={kind === k.id ? colors.textOnAccent : colors.textSecondary}>{k.label}</Txt>
          </Pressable>
        ))}
      </View>
      <View style={{ gap: 8 }}>
        {COSMETICS.filter((x) => x.kind === kind).map((x) => {
          const got = isUnlocked(x, ctx);
          const on = s.character[key] === x.id;
          return (
            <Pressable key={x.id} disabled={!got} accessibilityState={{ selected: on, disabled: !got }} onPress={() => { tap(); s.setCharacter({ [key]: x.id }); }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: on ? colors.accentSoft : colors.glassCard, borderWidth: 1, borderColor: on ? colors.accent : colors.glassBorder, opacity: got ? 1 : 0.55 }}>
              {kind === 'frame' ? <View style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 3, borderColor: x.value }} />
                : kind === 'background' ? <View style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: x.value.split(',')[0] }} />
                  : <Icon name={kind === 'effect' ? 'sparkles' : 'crown'} size={20} color={got ? colors.accentLight : colors.textTertiary} />}
              <View style={{ flex: 1 }}>
                <Txt v="headingS">{x.name}</Txt>
                <Txt v="bodyS" color={colors.textTertiary}>{unlockText(x, (i) => RANKS[i].name, (id) => bossById(id)?.name ?? id)}</Txt>
              </View>
              <Icon name={on ? 'check' : got ? 'chevR' : 'lock'} size={16} color={on ? colors.accentLight : colors.textTertiary} />
            </Pressable>
          );
        })}
      </View>
      <Txt v="caption" color={colors.textTertiary}>Everything here is earned by real progress. Nothing can be bought, and XP is never spent.</Txt>

      <SectionHeader title="Attributes" action="Skill tree" onAction={() => router.push('/tree' as never)} />
      <Card style={{ gap: 10 }}>
        {c.paths.slice(0, 6).map((p) => (
          <View key={p.id} style={{ gap: 4 }}>
            <Row between><Row gap={8}><Icon name={p.icon} size={14} color={colors.accentLight} /><Txt v="bodyMStrong">{p.name}</Txt></Row><Txt v="hudS" color={colors.textSecondary}>LV {p.level}</Txt></Row>
            <ProgressBar progress={p.xp > 0 ? p.progress : 0} height={5} />
          </View>
        ))}
      </Card>

      <SectionHeader title="Earned achievements" action="All" onAction={() => router.push('/achievements')} />
      <Card style={{ gap: 10 }}>
        {ACHIEVEMENTS.filter((a) => s.achievements[a.id]).slice(0, 6).map((a) => <Row key={a.id} gap={10}><Icon name="star" size={16} color={colors.accentLight} /><Txt v="bodyM" style={{ flex: 1 }}>{a.name}</Txt></Row>)}
        {ctx.achievements === 0 && <Txt v="bodyS" color={colors.textTertiary}>Complete your first mission to earn one.</Txt>}
      </Card>
    </Screen>
  );
}
