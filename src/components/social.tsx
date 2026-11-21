import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Icon } from '@/components/icon';
import { Button, Card, Row, tap, Txt } from '@/components/ui';
import { isOnline, leagueById, online, type BoardRow, type Crest } from '@/lib/social';
import { useSession } from '@/lib/sync';
import { colors, radius, tint } from '@/theme';

export const MEDALS = ['#E3B341', '#C0C7D1', '#B87333'] as const; // gold, silver, bronze

const initials = (name: string) => name.replace(/[^\p{L} ]/gu, ' ').trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';

/** A player's avatar: initials inside their crest frame colour, with their level. */
export function PlayerAvatar({ name, crest, size = 44, ring, active }: { name: string; crest?: Crest; size?: number; ring?: string; active?: string | null }) {
  const frame = ring ?? crest?.frame ?? colors.borderStrong;
  return (
    <View style={{ width: size, height: size }}>
      <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: frame, backgroundColor: tint(colors.accent, 0.16), alignItems: 'center', justifyContent: 'center' }}>
        <Txt v="headingS" style={{ fontSize: size * 0.34 }}>{initials(name)}</Txt>
      </View>
      {crest?.level ? (
        <View style={{ position: 'absolute', bottom: -4, alignSelf: 'center', paddingHorizontal: 5, height: 16, borderRadius: 8, backgroundColor: colors.accent, justifyContent: 'center' }}>
          <Txt v="caption" color={colors.textOnAccent} style={{ fontSize: 9 }}>{crest.level}</Txt>
        </View>
      ) : null}
      {isOnline(active ?? null) && <View style={{ position: 'absolute', right: 0, top: 0, width: 11, height: 11, borderRadius: 6, backgroundColor: '#3DDC97', borderWidth: 2, borderColor: colors.bgBase }} />}
    </View>
  );
}

/** League emblem: a shield in the league's colour. */
export function LeagueBadge({ id, size = 28, label }: { id?: string | null; size?: number; label?: boolean }) {
  const l = leagueById(id);
  return (
    <Row gap={6}>
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path d="M12 2 4 5v7c0 5 3.5 8.5 8 10 4.5-1.5 8-5 8-10V5z" fill={tint(l.color, 0.22)} stroke={l.color} strokeWidth={1.6} />
        <Path d="M12 7l1.6 3.3 3.6.5-2.6 2.5.6 3.6L12 15.2l-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" fill={l.color} />
      </Svg>
      {label && <Txt v="bodyMStrong" color={l.color}>{l.name}</Txt>}
    </Row>
  );
}

/** Top three, podium style: 1st in the middle and raised. */
export function Podium({ rows, me }: { rows: BoardRow[]; me?: string }) {
  const order = [rows[1], rows[0], rows[2]];
  return (
    <Row gap={8} style={{ alignItems: 'flex-end' }}>
      {order.map((r, i) => {
        const place = i === 1 ? 1 : i === 0 ? 2 : 3;
        if (!r) return <View key={place} style={{ flex: 1 }} />;
        const medal = MEDALS[place - 1];
        return (
          <Pressable key={r.user_id} accessibilityLabel={`${place}. ${r.name}, ${r.xp} XP`} onPress={() => { tap(); router.push(`/player/${r.user_id}` as never); }}
            style={{ flex: 1, alignItems: 'center', gap: 6, paddingTop: place === 1 ? 18 : 12, paddingBottom: 14, borderRadius: radius.xl, borderWidth: 1, borderColor: place === 1 ? medal : colors.glassBorder, backgroundColor: place === 1 ? tint(medal, 0.12) : colors.glassCard, marginBottom: place === 1 ? 14 : 0 }}>
            {place === 1 && <Icon name="crown" size={18} color={medal} />}
            <PlayerAvatar name={r.name} crest={r.crest} size={place === 1 ? 64 : 50} ring={medal} />
            <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: medal, alignItems: 'center', justifyContent: 'center', marginTop: 2 }}><Txt v="caption" color="#111">{place}</Txt></View>
            <Txt v="bodyMStrong" numberOfLines={1} color={r.user_id === me ? colors.accentLight : colors.textPrimary}>{r.name || 'Player'}</Txt>
            <Txt v="hudS" color={medal}>{r.xp.toLocaleString('en-US')} XP</Txt>
          </Pressable>
        );
      })}
    </Row>
  );
}

export function PlayerRow({ r, me }: { r: BoardRow; me?: string }) {
  const mine = r.user_id === me;
  return (
    <Pressable accessibilityLabel={`${r.place}. ${r.name}`} onPress={() => { tap(); router.push(`/player/${r.user_id}` as never); }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, borderWidth: 1, borderColor: mine ? colors.accent : colors.glassBorder, backgroundColor: mine ? colors.accentSoft : colors.glassCard }}>
      <Txt v="hudM" color={mine ? colors.accentLight : colors.textSecondary} style={{ width: 28, textAlign: 'center' }}>{r.place}</Txt>
      <PlayerAvatar name={r.name} crest={r.crest} size={38} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="bodyMStrong" numberOfLines={1}>{mine ? 'You' : r.name || 'Player'}</Txt>
        <Row gap={6}><LeagueBadge id={r.league} size={14} /><Txt v="caption" color={colors.textTertiary}>{r.crest.rankName ?? ''}{r.country ? ` · ${r.country}` : ''}</Txt></Row>
      </View>
      <Txt v="hudS">{r.xp.toLocaleString('en-US')}</Txt>
    </Pressable>
  );
}

/** Segmented control used across multiplayer screens. */
export function Segmented<T extends string>({ items, value, onChange }: { items: readonly { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={{ flexDirection: 'row', padding: 4, borderRadius: radius.pill, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
      {items.map((it) => (
        <Pressable key={it.id} accessibilityRole="tab" accessibilityState={{ selected: value === it.id }} onPress={() => { tap(); onChange(it.id); }}
          style={{ flex: 1, height: 34, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: value === it.id ? colors.accent : 'transparent' }}>
          <Txt v="bodyS" color={value === it.id ? colors.textOnAccent : colors.textSecondary}>{it.label}</Txt>
        </Pressable>
      ))}
    </View>
  );
}

/**
 * Multiplayer needs an account. Shows a clear gate instead of sample players.
 * Children render only when the backend is connected and the user is signed in.
 */
export function SignedIn({ children }: { children: (userId: string) => ReactNode }) {
  const session = useSession();
  if (!online()) {
    return <Card><Txt v="headingS">Multiplayer is offline in this build</Txt><Txt v="bodyS" color={colors.textSecondary}>Your progress still saves on this phone.</Txt></Card>;
  }
  if (!session) {
    return (
      <Card style={{ alignItems: 'center', paddingVertical: 24, gap: 10 }}>
        <Icon name="users" size={28} color={colors.accentLight} />
        <Txt v="headingM" center>Enter the multiplayer world</Txt>
        <Txt v="bodyS" color={colors.textSecondary} center>Sign in to see real rankings, join a guild, add friends and chat. Only real players appear here.</Txt>
        <Button label="Log in" onPress={() => router.push('/log-in')} style={{ alignSelf: 'stretch' }} />
        <Button label="Create account" kind="secondary" onPress={() => router.push('/sign-up')} style={{ alignSelf: 'stretch' }} />
      </Card>
    );
  }
  return <>{children(session.user.id)}</>;
}

export function Loading({ error, empty }: { error?: string | null; empty?: string }) {
  return <Txt v="bodyS" color={error ? colors.danger : colors.textTertiary} center style={{ paddingVertical: 16 }}>{error ? `Couldn’t load: ${error}` : empty ?? 'Loading…'}</Txt>;
}
