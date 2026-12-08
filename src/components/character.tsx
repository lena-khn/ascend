import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient as SvgGradient, Path, Polygon, Stop } from 'react-native-svg';

import { ProgressBar } from '@/components/rpg';
import { EaglePaths } from '@/components/eagle';
import { Row, tap, Txt } from '@/components/ui';
import { auraOf, cosmeticById } from '@/data/cosmetics';
import { pathStats } from '@/data/paths';
import { levelFromXp, RANKS } from '@/lib/xp';
import { rankOf, totalXp, useApp } from '@/store/app';
import { colors, glow, radius, tint } from '@/theme';

/**
 * The character's crest: the falcon inside a frame that evolves with rank.
 * Stage 0 is the bare eagle; each rank adds a ring, wings, a shield, points and light.
 */
export function Crest({ stage, size = 96, frame = colors.borderStrong, effect = 0 }: { stage: number; size?: number; frame?: string; effect?: number }) {
  const light = RANKS[Math.min(stage, RANKS.length - 1)].color;
  return (
    <View style={[{ width: size, height: size }, effect > 0 && { shadowColor: colors.accent, shadowOpacity: effect, shadowRadius: 24 * effect, shadowOffset: { width: 0, height: 0 } }]}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <SvgGradient id="crestFill" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" />
            <Stop offset="1" stopColor="#9C9C9C" />
          </SvgGradient>
        </Defs>
        {stage >= 4 && <Polygon points="50,4 90,27 90,73 50,96 10,73 10,27" fill={tint(light, 0.08)} stroke={light} strokeWidth={1.5} />}
        {stage >= 1 && <Circle cx="50" cy="50" r="40" fill="none" stroke={frame} strokeWidth={2} />}
        {stage >= 2 && <Circle cx="50" cy="50" r="34" fill="none" stroke={tint(light, 0.6)} strokeWidth={1} strokeDasharray="3 4" />}
        {stage >= 3 && (
          <G stroke={light} strokeWidth={1.6} fill="none" strokeLinecap="round">
            <Path d="M18 62 Q14 46 22 32" /><Path d="M22 68 Q16 52 24 38" />
            <Path d="M82 62 Q86 46 78 32" /><Path d="M78 68 Q84 52 76 38" />
          </G>
        )}
        {stage >= 5 && <Path d="M38 14 L42 6 L46 12 L50 3 L54 12 L58 6 L62 14 Z" fill={light} />}
        {stage >= 6 && <Circle cx="50" cy="50" r="46" fill="none" stroke={colors.legendary} strokeWidth={0.8} opacity={0.8} />}
        <G transform="translate(23 23) scale(0.2455) translate(-147 -84)">
          <EaglePaths />
        </G>
      </Svg>
    </View>
  );
}

/**
 * Everything the character card needs, from real progress. Premium items fall back to the free
 * default while Premium isn't active (they come back when it is); items bought with points stay.
 */
export function useCharacter() {
  const s = useApp();
  const total = totalXp(s);
  const lv = levelFromXp(total);
  const rk = rankOf(s);
  const premium = !!s.profile.premium;
  const pick = (id?: string) => { const c = cosmeticById(id); return c && (c.unlock.by !== 'premium' || premium) ? c : undefined; };
  const frame = pick(s.character.frame)?.value ?? colors.borderStrong;
  const bg = (pick(s.character.background)?.value ?? '#161616,#050505').split(',') as [string, string];
  const aura = pick(s.character.effect) ? auraOf(s.character.effect) : auraOf('fx-none');
  const effect = aura.strength;
  const title = pick(s.character.title)?.name ?? 'The Initiate';
  const animation = (pick(s.character.animation)?.value ?? 'breath') as 'breath' | 'pulse' | 'sweep';
  const character = pick(s.character.character) ?? cosmeticById('char-kael')!;
  const paths = pathStats(s).filter((p) => !p.private).sort((a, b) => b.xp - a.xp);
  return { s, total, lv, rk, frame, bg, effect, auraColor: aura.color, animation, character, title, paths, premium, name: s.profile.name || 'Player' };
}

/** The main character card: crest, name, title, rank, level and XP. */
export function CharacterCard({ onPress, compact }: { onPress?: () => void; compact?: boolean }) {
  const c = useCharacter();
  const top = c.paths.filter((p) => p.xp > 0).slice(0, 3);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${c.name}, level ${c.lv.level} ${c.rk.rank.name}`} disabled={!onPress} onPress={() => { tap(); onPress?.(); }}
      style={({ pressed }) => [{ borderRadius: radius.xxl, overflow: 'hidden', borderWidth: 1.5, borderColor: c.frame, transform: [{ scale: pressed ? 0.99 : 1 }] }, c.effect > 0.6 && glow]}>
      <LinearGradient colors={c.bg} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={{ padding: 16, gap: 12 }}>
        <Row gap={14}>
          <Crest stage={c.rk.index} size={compact ? 64 : 80} frame={c.frame} effect={c.effect} />
          <View style={{ flex: 1, gap: 4 }}>
            <Txt v="hudS" color={c.rk.rank.color} numberOfLines={1}>{c.rk.rank.name.toUpperCase()} · {c.title.toUpperCase()}</Txt>
            <Txt v="poster" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.05} style={{ fontSize: compact ? 20 : 24, lineHeight: compact ? 26 : 30 }}>{c.name}</Txt>
            <Row gap={6} style={{ alignItems: 'baseline' }}>
              <Txt v="hudM">LV {c.lv.level}</Txt>
              <Txt v="bodyS" color={colors.textSecondary} numberOfLines={1}>{c.total.toLocaleString('en-US')} XP</Txt>
            </Row>
          </View>
        </Row>
        <ProgressBar progress={c.lv.progress} height={6} />
        <Row between gap={8}>
          <Txt v="bodyS" color={colors.textSecondary} numberOfLines={1} style={{ flexShrink: 1 }}>{c.lv.toNext.toLocaleString('en-US')} XP to level {c.lv.level + 1}</Txt>
          <Txt v="bodyS" color={colors.accentLight}>+{c.s.xp.filter((e) => e.date === todayKey()).reduce((a, e) => a + e.amount, 0)} today</Txt>
        </Row>
        {!compact && top.length > 0 && (
          <Row gap={6} style={{ flexWrap: 'wrap' }}>
            {top.map((p) => <View key={p.id} style={{ minHeight: 26, paddingVertical: 3, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: colors.glass, justifyContent: 'center' }}><Txt v="caption" numberOfLines={1} maxFontSizeMultiplier={1.1}>{p.name} {p.level}</Txt></View>)}
          </Row>
        )}
      </LinearGradient>
    </Pressable>
  );
}

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
