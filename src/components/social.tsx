import { Image } from 'expo-image';
import { Redirect, router, useGlobalSearchParams, usePathname } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Icon } from '@/components/icon';
import { Card, Row, tap, Txt } from '@/components/ui';
import { useAvatarUrl, useGroupPhotoUrl } from '@/lib/avatars';
import { isOnline, leagueById, type BoardRow, type Crest } from '@/lib/social';
import { useAuth } from '@/lib/session';
import { colors, radius, soft, tint } from '@/theme';

export const MEDALS = ['#C49A35', '#9EA4AD', '#B07A4A'] as const; // gold, silver, bronze

const initials = (name: string) => name.replace(/[^\p{L} ]/gu, ' ').trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';

/** A player's avatar: initials inside their crest frame colour, with their level. */
export function PlayerAvatar({ name, crest, size = 44, ring, active, hideLevel, userId, groupPhoto }: { name: string; crest?: Crest; size?: number; ring?: string; active?: string | null; hideLevel?: boolean; userId?: string | null; groupPhoto?: string | null }) {
  const frame = ring ?? crest?.frame ?? colors.borderStrong;
  const person = useAvatarUrl(groupPhoto ? null : userId);
  const group = useGroupPhotoUrl(groupPhoto);
  const photo = group ?? person;
  return (
    <View style={{ width: size, height: size }}>
      <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: frame, backgroundColor: tint(colors.accent, 0.16), alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        {photo ? <Image source={{ uri: photo }} style={{ width: '100%', height: '100%' }} contentFit="cover" accessibilityLabel={`${name}'s picture`} /> : <Txt v="headingS" style={{ fontSize: size * 0.34 }}>{initials(name)}</Txt>}
      </View>
      {crest?.level && !hideLevel ? (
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
      {label && <Txt v="bodyMStrong">{l.name}</Txt>}
    </Row>
  );
}

/** XP with the gold bolt, as in the rankings. */
export function XpTag({ xp, size = 'hudS' }: { xp: number; size?: 'hudS' | 'hudM' }) {
  return (
    <Row gap={4}><Icon name="bolt" size={size === 'hudM' ? 16 : 13} color={colors.gold} filled /><Txt v={size}>{xp.toLocaleString('en-US')}</Txt></Row>
  );
}

/** "🔥 6 day streak" chip, only when the player shares a streak. */
export function StreakChip({ days }: { days?: number }) {
  if (!days) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', height: 20, paddingHorizontal: 8, borderRadius: radius.pill, backgroundColor: colors.goldSoft }}>
      <Icon name="flame" size={11} color={colors.gold} /><Txt v="caption" color={colors.textSecondary}>{days} day streak</Txt>
    </View>
  );
}

/** Top three: #1 raised in the middle on a gold-edged glass card with a crown; #2 left, #3 right. */
export function Podium({ rows, me }: { rows: BoardRow[]; me?: string }) {
  const order = [rows[1], rows[0], rows[2]];
  return (
    <Row gap={8} style={{ alignItems: 'center' }}>
      {order.map((r, i) => {
        const place = i === 1 ? 1 : i === 0 ? 2 : 3;
        if (!r) return <View key={place} style={{ flex: 1 }} />;
        const medal = MEDALS[place - 1];
        const first = place === 1;
        const size = first ? 72 : 54;
        return (
          <Pressable key={r.user_id} accessibilityLabel={`${place}. ${r.name}, ${r.xp} XP`} onPress={() => { tap(); router.push(`/player/${r.user_id}` as never); }}
            style={[{ flex: first ? 1.2 : 1, alignItems: 'center', gap: 4, paddingTop: first ? 14 : 16, paddingBottom: first ? 18 : 14, borderRadius: radius.xl, borderWidth: first ? 1.5 : 1, borderColor: first ? medal : colors.glassBorder, backgroundColor: first ? tint(medal, 0.1) : colors.glassCard, zIndex: first ? 2 : 1 },
              first ? { shadowColor: medal, shadowOpacity: 0.35, shadowRadius: 22, shadowOffset: { width: 0, height: 10 }, elevation: 8 } : soft]}>
            {first ? <Icon name="crown" size={22} color={medal} filled /> : <View style={{ height: 6 }} />}
            <View style={{ alignItems: 'center' }}>
              <PlayerAvatar name={r.name} crest={r.crest} size={size} ring={medal} hideLevel userId={r.user_id} />
              <View style={{ marginTop: -11, width: 22, height: 22, borderRadius: 11, backgroundColor: medal, borderWidth: 2, borderColor: colors.bgSurface, alignItems: 'center', justifyContent: 'center' }}><Txt v="caption" color={colors.textOnAccent}>{place}</Txt></View>
            </View>
            <Txt v="bodyMStrong" numberOfLines={1} style={{ maxWidth: '90%' }}>{r.user_id === me ? 'You' : r.name || 'Player'}</Txt>
            <XpTag xp={r.xp} size={first ? 'hudM' : 'hudS'} />
          </Pressable>
        );
      })}
    </Row>
  );
}

/** One leaderboard row. Your own row is highlighted in gold. */
export function PlayerRow({ r, me }: { r: BoardRow; me?: string }) {
  const mine = r.user_id === me;
  return (
    <Pressable accessibilityLabel={`${r.place}. ${mine ? 'You' : r.name}`} onPress={() => { tap(); router.push(`/player/${r.user_id}` as never); }}
      style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: radius.lg, borderWidth: mine ? 1.5 : 1, borderColor: mine ? colors.gold : colors.glassBorder, backgroundColor: mine ? colors.goldSoft : colors.glassCard }, soft]}>
      <Txt v="hudM" color={mine ? colors.gold : colors.textTertiary} style={{ width: 28, textAlign: 'center' }}>{r.place}</Txt>
      <PlayerAvatar name={r.name} crest={r.crest} size={40} userId={r.user_id} />
      <View style={{ flex: 1, gap: 4 }}>
        <Row gap={6}><Txt v="bodyMStrong" numberOfLines={1} style={{ flexShrink: 1 }}>{mine ? 'You' : r.name || 'Player'}</Txt><LeagueBadge id={r.league} size={14} /></Row>
        {r.crest.streak ? <StreakChip days={r.crest.streak} /> : <Txt v="caption" color={colors.textTertiary}>{[r.crest.level ? `Level ${r.crest.level}` : null, r.crest.rankName, r.country].filter(Boolean).join(' · ')}</Txt>}
      </View>
      <XpTag xp={r.xp} />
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
 * Gate for screens that need an account. Uses the ONE shared session (src/lib/session.tsx):
 *  - while the saved session is being restored: a spinner (never a login prompt),
 *  - signed in: renders the screen with the user's id,
 *  - signed out: sends you to the normal log-in screen and brings you back here afterwards.
 */
export function SignedIn({ children }: { children: (userId: string) => ReactNode }) {
  const auth = useAuth();
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  if (auth.status === 'offline') {
    return <Card><Txt v="headingS">Multiplayer is offline in this build</Txt><Txt v="bodyS" color={colors.textSecondary}>Your progress still saves on this phone.</Txt></Card>;
  }
  if (auth.status === 'loading') return <ActivityIndicator color={colors.textTertiary} style={{ paddingVertical: 32 }} accessibilityLabel="Loading your account" />;
  if (auth.status === 'signedOut' || !auth.userId) {
    // Keep query parameters that aren't already part of the path (e.g. ?guild=…), so we come back to the same place.
    const extra = Object.entries(params).filter(([, v]) => typeof v === 'string' && !pathname.split('/').includes(v as string));
    const next = pathname + (extra.length ? '?' + extra.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&') : '');
    return <Redirect href={{ pathname: '/log-in', params: { next } } as never} />;
  }
  return <>{children(auth.userId)}</>;
}

export function Loading({ error, empty }: { error?: string | null; empty?: string }) {
  return <Txt v="bodyS" color={error ? colors.danger : colors.textTertiary} center style={{ paddingVertical: 16 }}>{error ? `Couldn’t load: ${error}` : empty ?? 'Loading…'}</Txt>;
}
