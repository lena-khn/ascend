import { router } from 'expo-router';
import { View } from 'react-native';

import { Crest, useCharacter } from '@/components/character';
import { Icon } from '@/components/icon';
import { PressScale } from '@/components/motion';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { ProgressBar } from '@/components/rpg';
import { Eyebrow, Row, tap, Txt } from '@/components/ui';
import { COSMETICS } from '@/data/cosmetics';
import { RANKS } from '@/lib/xp';
import { colors, tint } from '@/theme';

// Journey → Path: the climb through the seven ranks, drawn as one ascent. Everything is read from
// real progress (XP, earned achievements, best streak): reached ranks are lit, the next one shows
// exactly what it still needs, later ones show what they ask and what they unlock.

const fmt = (n: number) => n.toLocaleString('en-US');

export function Ascent() {
  const { lv, rk, total, s } = useCharacter();
  const achieved = Object.keys(s.achievements).length;
  const order = [...RANKS.keys()].reverse(); // the summit at the top, where you're climbing to
  const next = rk.next;

  return (
    <View style={{ gap: 16 }}>
      {/* Where you stand: the crest of your rank, lit from behind. Journey is about the climb, so the
          rank is the hero here; the character himself lives on Home and Character. */}
      <View style={{ alignItems: 'center', gap: 6, paddingTop: 8, paddingBottom: 12 }}>
        <View style={{ width: 168, height: 132, alignItems: 'center', justifyContent: 'center' }}>
          <Svg pointerEvents="none" width={168} height={168} style={{ position: 'absolute', top: -18 }}>
            <Defs>
              <RadialGradient id="rankLight" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={colors.steel} stopOpacity={0.12} />
                <Stop offset="1" stopColor={colors.steel} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#rankLight)" />
          </Svg>
          <Crest stage={rk.index} size={116} frame={colors.steel} />
        </View>
        <Eyebrow text={`Stage ${rk.index + 1} of ${RANKS.length}`} />
        <Txt v="displayL" center numberOfLines={1}>{rk.rank.name}</Txt>
        <Txt v="bodyS" color={colors.textSecondary} center numberOfLines={1}>{next ? `${Math.round(rk.progress * 100)}% of the way to ${next.name}` : 'You reached the summit. Keep it.'}</Txt>
        {next && <View style={{ alignSelf: 'stretch', marginTop: 10, marginHorizontal: 40 }}><ProgressBar progress={rk.progress} height={3} /></View>}
      </View>

      <View>
        {order.map((i, k) => {
          const r = RANKS[i];
          const reached = i <= rk.index;
          const current = i === rk.index;
          const isNext = i === rk.index + 1;
          const unlocks = COSMETICS.filter((c) => c.unlock.by === 'rank' && c.unlock.index === i);
          const last = k === order.length - 1;
          // The line below a node is lit once you've climbed past it.
          const lineLit = i - 1 >= 0 && i - 1 < rk.index + 1 && reached;
          return (
            <View key={r.id} style={{ flexDirection: 'row', gap: 14 }}>
              <View style={{ width: 64, alignItems: 'center' }}>
                <View style={[{ width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
                  current && { backgroundColor: colors.steelGlow, borderWidth: 1, borderColor: tint(colors.steel, 0.55) }]}>
                  <View style={{ opacity: reached || isNext ? 1 : 0.35 }}><Crest stage={i} size={current ? 54 : 44} frame={reached ? colors.steel : colors.borderStrong} /></View>
                </View>
                {!last && <View style={{ flex: 1, width: 2, minHeight: 24, marginVertical: 4, borderRadius: 1, backgroundColor: lineLit ? colors.steel : colors.borderStrong, opacity: lineLit ? 0.7 : 1 }} />}
              </View>
              <View style={{ flex: 1, minWidth: 0, paddingTop: 10, paddingBottom: last ? 0 : 22, gap: 6 }}>
                <Row gap={8}>
                  <Txt v="headingM" color={reached || isNext ? colors.textPrimary : colors.textTertiary} numberOfLines={1} style={{ flexShrink: 1 }}>{r.name}</Txt>
                  {current && <Txt v="hudS" color={colors.steel} style={{ letterSpacing: 1.4 }}>YOU ARE HERE</Txt>}
                  {reached && !current && <Icon name="check" size={14} color={colors.steel} />}
                </Row>
                {isNext && next ? (
                  <View style={{ gap: 10, paddingTop: 2 }}>
                    {rk.requirements.map((q) => (
                      <View key={q.label} style={{ gap: 4 }}>
                        <Row between><Txt v="bodyS" color={colors.textSecondary}>{q.label}</Txt><Txt v="caption" color={q.have >= q.need ? colors.steel : colors.textTertiary} style={{ fontVariant: ['tabular-nums'] }}>{q.have >= q.need ? 'Done' : `${fmt(q.have)} / ${fmt(q.need)}`}</Txt></Row>
                        <ProgressBar progress={q.have / q.need} height={3} />
                      </View>
                    ))}
                  </View>
                ) : !reached ? (
                  <Txt v="bodyS" color={colors.textTertiary}>{fmt(r.min)} XP · {r.achievements} achievements · {r.streak}-day best streak</Txt>
                ) : current ? (
                  <Txt v="bodyS" color={colors.textSecondary}>Level {lv.level} · {fmt(total)} XP · {achieved} achievements</Txt>
                ) : null}
                {unlocks.length > 0 && (
                  <Txt v="caption" color={reached ? colors.steel : colors.textTertiary} numberOfLines={1}>{reached ? 'Unlocked' : 'Unlocks'} {unlocks.map((c) => c.name).join(', ')}</Txt>
                )}
              </View>
            </View>
          );
        })}
      </View>

      <PressScale accessibilityRole="button" onPress={() => { tap(); router.push('/rank' as never); }} scaleTo={0.98}
        style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8 }}>
        <Txt v="bodyMStrong" color={colors.steel}>How ranks work</Txt><Icon name="chevR" size={14} color={colors.steel} />
      </PressScale>
    </View>
  );
}
