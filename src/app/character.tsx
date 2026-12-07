import { router } from 'expo-router';
import { useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Crest, useCharacter } from '@/components/character';
import { PlayerPortrait } from '@/components/player-portrait';
import { Segmented } from '@/components/social';
import { Icon } from '@/components/icon';
import { ProgressBar } from '@/components/rpg';
import { Card, Eyebrow, Row, Screen, SectionHeader, tap, TopBar, Txt } from '@/components/ui';
import { bossById } from '@/data/bosses';
import { ACHIEVEMENTS } from '@/data/content';
import { COSMETICS, isUnlocked, unlockProgress, unlockText, type CosmeticKind } from '@/data/cosmetics';
import { RANKS } from '@/lib/xp';
import { colors, radius, tint } from '@/theme';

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

  const { width } = useWindowDimensions();
  const showH = Math.round(Math.min(width * 1.25, 520));

  return (
    <Screen>
      <TopBar title="Character" />

      {/* The showcase: your character in the backdrop, light and frame you've equipped. */}
      <View style={{ height: showH, borderRadius: radius.xxl, overflow: 'hidden', borderWidth: 1.5, borderColor: c.frame }}>
        <LinearGradient colors={c.bg} style={StyleSheet.absoluteFill} />
        <View style={{ position: 'absolute', top: -showH * 0.02, alignSelf: 'center' }}>
          <PlayerPortrait height={showH * 1.12} aura={c.effect} base={c.bg[1]} fadeSides pulseOn={c.total} />
        </View>
        <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.75)', '#000000']} locations={[0, 0.5, 1]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: showH * 0.42 }} />
        <View style={{ position: 'absolute', left: 18, right: 18, bottom: 18, gap: 8 }}>
          <Eyebrow text={c.title} />
          <Txt v="displayL" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{c.name}</Txt>
          <Row gap={8}>
            <Crest stage={c.rk.index} size={26} frame={c.frame} />
            <Txt v="bodyMStrong" color={colors.textSecondary}>{c.rk.rank.name}</Txt>
            <View style={{ flex: 1 }} />
            <Txt v="hudS" color={colors.steel} style={{ letterSpacing: 1.4 }}>LV</Txt>
            <Txt v="hudM">{c.lv.level}</Txt>
          </Row>
          <ProgressBar progress={c.lv.progress} height={6} />
          <Row between>
            <Txt v="caption" color={colors.textTertiary} style={{ fontVariant: ['tabular-nums'] }}>{c.total.toLocaleString('en-US')} XP total</Txt>
            <Txt v="caption" color={colors.textSecondary}>{c.lv.toNext.toLocaleString('en-US')} to level {c.lv.level + 1}</Txt>
          </Row>
        </View>
      </View>

      <View style={{ flexDirection: 'row', borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderSubtle, backgroundColor: colors.bgSurface }}>
        {[[String(missionsDone), 'Check-ins'], [String(ctx.achievements), 'Achievements'], [String(ctx.bosses.length), 'Bosses'], [String(goalsDone), 'Goals']].map(([v, l], i) => (
          <View key={l} style={{ flex: 1, alignItems: 'center', paddingVertical: 12, borderLeftWidth: i ? 1 : 0, borderColor: colors.borderSubtle }}>
            <Txt v="hudM">{v}</Txt><Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{l}</Txt>
          </View>
        ))}
      </View>

      <SectionHeader title="Customise" />
      <Segmented items={KINDS.map((k) => ({ id: k.id, label: k.label }))} value={kind} onChange={setKind} />
      <View style={{ gap: 8 }}>
        {COSMETICS.filter((x) => x.kind === kind).map((x) => {
          const got = isUnlocked(x, ctx);
          const on = s.character[key] === x.id;
          const p = unlockProgress(x, ctx);
          return (
            <Pressable key={x.id} disabled={!got} accessibilityRole="button" accessibilityLabel={`${x.name}. ${got ? (on ? 'Equipped' : 'Tap to equip') : `Locked. ${unlockText(x, (i) => RANKS[i].name, (id) => bossById(id)?.name ?? id)}`}`}
              accessibilityState={{ selected: on, disabled: !got }} onPress={() => { tap(); s.setCharacter({ [key]: x.id }); }}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: on ? colors.accentSoft : colors.glassCard, borderWidth: 1, borderColor: on ? tint(colors.steel, 0.6) : colors.glassBorder, opacity: pressed ? 0.85 : 1 })}>
              <View style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgElevated, opacity: got ? 1 : 0.5 }}>
                {kind === 'frame' ? <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 3, borderColor: x.value }} />
                  : kind === 'background' ? <LinearGradient colors={x.value.split(',') as [string, string]} style={{ width: 28, height: 28, borderRadius: 8, borderWidth: 1, borderColor: colors.borderStrong }} />
                    : <Icon name={kind === 'effect' ? 'sparkles' : 'crown'} size={18} color={got ? colors.steel : colors.textTertiary} />}
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                <Txt v="headingS" color={got ? colors.textPrimary : colors.textSecondary} numberOfLines={1}>{x.name}</Txt>
                {got ? <Txt v="bodyS" color={on ? colors.steel : colors.textTertiary}>{on ? 'Equipped' : 'Tap to equip'}</Txt> : (
                  <>
                    <Txt v="bodyS" color={colors.textTertiary} numberOfLines={1}>{unlockText(x, (i) => RANKS[i].name, (id) => bossById(id)?.name ?? id)}</Txt>
                    {x.unlock.by !== 'boss' && <ProgressBar progress={p} height={3} />}
                  </>
                )}
              </View>
              <Icon name={on ? 'check' : got ? 'chevR' : 'lock'} size={16} color={on ? colors.steel : colors.textTertiary} />
            </Pressable>
          );
        })}
      </View>
      <Txt v="caption" color={colors.textTertiary}>Everything here is earned by real progress. Nothing can be bought, and XP is never spent.</Txt>

      <SectionHeader title="Attributes" action="Skills" onAction={() => router.push('/tree' as never)} />
      <Card style={{ gap: 10 }}>
        {c.paths.slice(0, 6).map((p) => (
          <View key={p.id} style={{ gap: 4 }}>
            <Row between><Row gap={8}><Icon name={p.icon} size={14} color={colors.steel} /><Txt v="bodyMStrong">{p.name}</Txt></Row><Txt v="hudS" color={colors.textSecondary}>LV {p.level}</Txt></Row>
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
