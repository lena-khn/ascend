import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Pressable, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { LeagueBadge, MEDALS, PlayerAvatar } from '@/components/social';
import { tap, Txt } from '@/components/ui';
import { leagueById, type BoardRow } from '@/lib/social';
import { colors, fonts, radius, soft, tint } from '@/theme';

const openPlayer = (id: string) => { tap(); router.push(`/player/${id}` as never); };
const displayName = (r: BoardRow) => r.name || r.username || 'Player';
/** "Level 12" when the player shares stats, otherwise their league — never an invented number. */
const levelText = (r: BoardRow) => (r.crest?.level ? `Level ${r.crest.level}` : `${leagueById(r.league).name} league`);
const fmt = (n: number) => n.toLocaleString('en-US');

// ---- Graphics ---------------------------------------------------------------------------------

/** A small gold crown with three jewels. Drawn, not an emoji, so it matches on every platform. */
export function Crown({ width = 40 }: { width?: number }) {
  const h = width * 0.7;
  return (
    <Svg width={width} height={h} viewBox="0 0 40 28">
      <Defs>
        <LinearGradient id="crownFill" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#F0D58A" />
          <Stop offset="1" stopColor={MEDALS[0]} />
        </LinearGradient>
      </Defs>
      <Path d="M4 9.5 12 17 20 5l8 12 8-7.5-3 14.5H7z" fill="url(#crownFill)" stroke="#8C6A22" strokeWidth={1} strokeLinejoin="round" />
      <Path d="M7.6 21h24.8" stroke="#8C6A22" strokeWidth={1} opacity={0.6} />
      <Circle cx="4" cy="8.5" r="2.4" fill="#F0D58A" />
      <Circle cx="20" cy="4" r="2.6" fill="#F0D58A" />
      <Circle cx="36" cy="8.5" r="2.4" fill="#F0D58A" />
    </Svg>
  );
}

/** A round medal with the place number, sitting on the avatar's lower edge. */
function Medal({ place, size = 24 }: { place: number; size?: number }) {
  const c = MEDALS[place - 1];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c, borderWidth: 2, borderColor: colors.bgBase, alignItems: 'center', justifyContent: 'center' }}>
      <Txt v="caption" color="#000000" allowFontScaling={false} style={{ fontFamily: fonts.bold, fontSize: size * 0.46, lineHeight: size * 0.6 }}>{place}</Txt>
    </View>
  );
}

// ---- Podium -----------------------------------------------------------------------------------

/** Top three: #1 in the centre (larger, crowned), #2 on the left, #3 on the right, on glass steps. */
export function Podium({ rows, me }: { rows: BoardRow[]; me: string }) {
  const seats: { r?: BoardRow; place: 1 | 2 | 3 }[] = [{ r: rows[1], place: 2 }, { r: rows[0], place: 1 }, { r: rows[2], place: 3 }];
  return (
    <View accessibilityRole="list" accessibilityLabel="Top three" style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
      {seats.map((s) => <Seat key={s.place} r={s.r} place={s.place} me={me} />)}
    </View>
  );
}

const STEP = { 1: 66, 2: 50, 3: 40 } as const;

function Seat({ r, place, me }: { r?: BoardRow; place: 1 | 2 | 3; me: string }) {
  const first = place === 1;
  const medal = MEDALS[place - 1];
  const size = first ? 78 : 58;
  const flex = first ? 1.18 : 1;

  if (!r) {
    // An open spot: nobody has earned enough XP for this place yet.
    return (
      <View style={{ flex, alignItems: 'center', gap: 8 }}>
        <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' }}>
          <Txt v="hudM" color={colors.textTertiary}>{place}</Txt>
        </View>
        <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>Open spot</Txt>
        <View style={{ alignSelf: 'stretch', height: STEP[place], borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderBottomWidth: 0, borderColor: colors.glassBorder }} />
      </View>
    );
  }

  const mine = r.user_id === me;
  return (
    <Pressable onPress={() => openPlayer(r.user_id)} accessibilityRole="button"
      accessibilityLabel={`Place ${r.place}: ${mine ? 'you' : displayName(r)}, ${levelText(r)}, ${fmt(r.xp)} XP. Opens profile.`}
      style={({ pressed }) => ({ flex, minWidth: 0, alignItems: 'center', opacity: pressed ? 0.85 : 1 })}>
      {first ? <View style={{ marginBottom: -4, zIndex: 2 }}><Crown width={38} /></View> : null}
      <View style={{ alignItems: 'center' }}>
        <View style={[{ padding: 3, borderRadius: size, borderWidth: first ? 2 : 1.5, borderColor: medal, backgroundColor: tint(medal, 0.1) },
          null]}>
          <PlayerAvatar name={displayName(r)} crest={r.crest} size={size} ring={colors.bgBase} hideLevel userId={r.user_id} />
        </View>
        <View style={{ marginTop: -13 }}><Medal place={place} size={first ? 26 : 22} /></View>
      </View>
      <View style={{ alignSelf: 'stretch', alignItems: 'center', marginTop: 6, gap: 1, paddingHorizontal: 2 }}>
        <Txt v={first ? 'headingS' : 'bodyMStrong'} numberOfLines={1} center style={{ maxWidth: '100%' }}>{displayName(r)}</Txt>
        <Txt v="caption" color={colors.textTertiary} numberOfLines={1} center style={{ maxWidth: '100%' }}>{mine ? 'You · ' : ''}{levelText(r)}</Txt>
      </View>
      {/* The step: XP for this period, the taller the better the place */}
      <View style={[{ alignSelf: 'stretch', marginTop: 8, height: STEP[place], borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, borderWidth: 1, borderBottomWidth: 0,
        borderColor: first ? tint(medal, 0.55) : colors.glassBorder, backgroundColor: first ? tint(medal, 0.12) : colors.glassCard, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }, soft]}>
        <Txt v={first ? 'hudM' : 'headingS'} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontVariant: ['tabular-nums'] }}>{fmt(r.xp)}</Txt>
        <Txt v="caption" color={first ? medal : colors.textTertiary} style={{ fontSize: 10, letterSpacing: 0.8 }}>XP</Txt>
      </View>
    </Pressable>
  );
}

// ---- List rows --------------------------------------------------------------------------------

/** One leaderboard row: place, avatar, name, level + league, XP. Top three get a medal tint; yours is outlined. */
export function LeaderRow({ r, me }: { r: BoardRow; me: string }) {
  const mine = r.user_id === me;
  const medal = r.place <= 3 ? MEDALS[r.place - 1] : null;
  return (
    <Pressable onPress={() => openPlayer(r.user_id)} accessibilityRole="button"
      accessibilityLabel={`Place ${r.place}: ${mine ? 'you' : displayName(r)}, ${levelText(r)}, ${fmt(r.xp)} XP. Opens profile.`}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 10, paddingHorizontal: 12, borderRadius: radius.lg, opacity: pressed ? 0.85 : 1,
        borderWidth: mine ? 1.5 : 1, borderColor: mine ? tint(colors.steel, 0.7) : medal ? tint(medal, 0.35) : colors.glassBorder,
        backgroundColor: mine ? colors.accentSoft : medal ? tint(medal, 0.07) : colors.glassCard }]}>
      <View style={{ width: 30, alignItems: 'center' }}>
        <Txt v="hudM" color={medal ?? (mine ? colors.textPrimary : colors.textTertiary)} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{r.place}</Txt>
      </View>
      <PlayerAvatar name={displayName(r)} crest={r.crest} size={38} ring={medal ?? undefined} hideLevel userId={r.user_id} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Txt v="bodyMStrong" numberOfLines={1} style={{ flexShrink: 1 }}>{displayName(r)}</Txt>
          {mine && <View style={{ paddingHorizontal: 6, height: 16, borderRadius: radius.pill, backgroundColor: colors.steel, justifyContent: 'center' }}><Txt v="caption" color={colors.textOnAccent} allowFontScaling={false} style={{ fontSize: 9, lineHeight: 12, fontFamily: fonts.bold }}>YOU</Txt></View>}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <LeagueBadge id={r.league} size={12} />
          <Txt v="caption" color={colors.textTertiary} numberOfLines={1} style={{ flexShrink: 1 }}>{levelText(r)}</Txt>
        </View>
      </View>
      <View style={{ alignItems: 'flex-end', minWidth: 58 }}>
        <Txt v="hudM" numberOfLines={1}>{fmt(r.xp)}</Txt>
        <Txt v="caption" color={colors.textTertiary} style={{ fontSize: 10, letterSpacing: 0.8 }}>XP</Txt>
      </View>
    </Pressable>
  );
}

// ---- Loading skeleton -------------------------------------------------------------------------

/** Placeholder podium and rows while a board loads, so the layout doesn't jump. */
export function BoardSkeleton() {
  const [pulse] = useState(() => new Animated.Value(0.5));
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0.5, duration: 700, useNativeDriver: true }),
    ]));
    a.start();
    return () => a.stop();
  }, [pulse]);
  const block = { backgroundColor: colors.bgElevated };
  return (
    <Animated.View accessibilityLabel="Loading rankings" style={{ opacity: pulse, gap: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
        {([2, 1, 3] as const).map((p) => (
          <View key={p} style={{ flex: p === 1 ? 1.18 : 1, alignItems: 'center', gap: 8 }}>
            {p === 1 && <View style={{ height: 22 }} />}
            <View style={[block, { width: p === 1 ? 84 : 64, height: p === 1 ? 84 : 64, borderRadius: 42 }]} />
            <View style={[block, { width: '70%', height: 12, borderRadius: 6 }]} />
            <View style={[block, { alignSelf: 'stretch', height: STEP[p], borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl }]} />
          </View>
        ))}
      </View>
      {[0, 1, 2, 3].map((i) => <View key={i} style={[block, { height: 60, borderRadius: radius.lg }]} />)}
    </Animated.View>
  );
}
