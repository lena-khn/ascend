import { router } from 'expo-router';
import { View } from 'react-native';

import { Crest, useCharacter } from '@/components/character';
import { Icon } from '@/components/icon';
import { PressScale } from '@/components/motion';
import { CharacterBanner } from '@/components/player-portrait';
import { ProgressBar } from '@/components/rpg';
import { Eyebrow, Row, tap, Txt } from '@/components/ui';
import { COSMETICS } from '@/data/cosmetics';
import { RANKS } from '@/lib/xp';
import { colors, radius, tint } from '@/theme';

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
      {/* Where you stand: the character, the stage, and the one next step. */}
      <CharacterBanner height={196} pulseOn={total}>
        <View style={{ flex: 1, justifyContent: 'space-between' }}>
          <View style={{ gap: 6 }}>
            <Eyebrow text={`Stage ${rk.index + 1} of ${RANKS.length}`} />
            <Txt v="displayM" numberOfLines={1}>{rk.rank.name}</Txt>
            <Txt v="bodyS" color={colors.textSecondary} numberOfLines={2}>{next ? `Next: ${next.name}. ${Math.round(rk.progress * 100)}% of the way there.` : 'You reached the summit. Keep it.'}</Txt>
          </View>
          {next && <ProgressBar progress={rk.progress} height={6} />}
        </View>
      </CharacterBanner>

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
                  {current && <Tag text="You are here" lit />}
                  {reached && !current && <Icon name="check" size={14} color={colors.steel} />}
                </Row>
                {isNext && next ? (
                  <View style={{ gap: 8, padding: 12, borderRadius: radius.lg, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderSubtle }}>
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
                  <Row gap={6} style={{ flexWrap: 'wrap' }}>
                    {unlocks.map((c) => <Tag key={c.id} text={`${reached ? 'Unlocked' : 'Unlocks'}: ${c.name}`} lit={reached} />)}
                  </Row>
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

function Tag({ text, lit }: { text: string; lit?: boolean }) {
  return (
    <View style={{ paddingHorizontal: 8, minHeight: 22, paddingVertical: 2, borderRadius: radius.pill, justifyContent: 'center', backgroundColor: lit ? colors.accentSoft : colors.bgElevated, borderWidth: 1, borderColor: lit ? tint(colors.steel, 0.35) : 'transparent' }}>
      <Txt v="caption" allowFontScaling={false} color={lit ? colors.steel : colors.textTertiary} numberOfLines={1}>{text}</Txt>
    </View>
  );
}
