import { Image } from 'expo-image';
import { Redirect, router, useGlobalSearchParams, usePathname } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Icon } from '@/components/icon';
import { Card, Label, Row, tap, Txt } from '@/components/ui';
import { auraOf, cosmeticById } from '@/data/cosmetics';
import { useAvatar, useGroupPhotoUrl } from '@/lib/avatars';
import { isOnline, leagueById, type Crest } from '@/lib/social';
import { useAuth } from '@/lib/session';
import { colors, fonts, radius, tint } from '@/theme';

export const MEDALS = ['#C49A35', '#9EA4AD', '#B07A4A'] as const; // gold, silver, bronze

const initials = (name: string) => name.replace(/[^\p{L} ]/gu, ' ').trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';

/** The character avatar: the approved Kael art, cropped to the face (same art as Home and the showcase). */
export const CHARACTER_AVATAR = require('../../assets/characters/kael/avatar.webp');

/**
 * A person's picture, the same everywhere: their uploaded photo or their ASCEND character, as they
 * chose (Profile → Picture). Ring = their frame cosmetic. Groups show their group picture or emblem.
 * `link` makes the picture open that person's profile.
 */
export function PlayerAvatar({ name, crest, size = 44, ring, active, hideLevel, userId, groupPhoto, isGroup, link }: { name: string; crest?: Crest; size?: number; ring?: string; active?: string | null; hideLevel?: boolean; userId?: string | null; groupPhoto?: string | null; /** A group without a photo shows a group emblem, not initials of its name. */ isGroup?: boolean; link?: boolean }) {
  const person = useAvatar(groupPhoto || isGroup ? null : userId, size <= 64);
  const group = useGroupPhotoUrl(groupPhoto);
  const look = person.kind === 'character' ? person.look : null;
  const frame = ring ?? cosmeticById(look?.frame)?.value ?? crest?.frame ?? colors.borderStrong;
  const aura = look ? auraOf(look.effect) : null;
  const photo = group ?? (person.kind === 'photo' ? person.url : null);
  const body = (
    <View style={{ width: size, height: size }}>
      <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: size >= 72 ? 2.5 : 2, borderColor: frame, backgroundColor: isGroup ? tint(colors.steel, 0.14) : colors.bgRaised, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        {photo ? <Image source={{ uri: photo }} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={120} accessibilityLabel={`${name}'s picture`} />
          : person.kind === 'character' ? (
            <>
              {aura && aura.strength > 0 && <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: tint(aura.color, 0.1 + aura.strength * 0.18) }} />}
              <Image source={CHARACTER_AVATAR} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={0} accessibilityLabel={`${name}'s character`} />
            </>
          )
          : isGroup ? <Icon name="users" size={size * 0.44} color={colors.steel} />
          : person.kind === 'loading' ? null
          : <Txt v="headingS" color={colors.textSecondary} style={{ fontSize: size * 0.34 }}>{initials(name)}</Txt>}
      </View>
      {crest?.level && !hideLevel ? (
        <View style={{ position: 'absolute', bottom: -4, alignSelf: 'center', paddingHorizontal: 5, height: 16, borderRadius: 8, backgroundColor: colors.bgBase, borderWidth: 1, borderColor: tint(colors.steel, 0.6), justifyContent: 'center' }}>
          <Txt v="caption" color={colors.textPrimary} style={{ fontSize: 9 }}>{crest.level}</Txt>
        </View>
      ) : null}
      {isOnline(active ?? null) && <View style={{ position: 'absolute', right: 0, top: 0, width: 11, height: 11, borderRadius: 6, backgroundColor: '#3DDC97', borderWidth: 2, borderColor: colors.bgBase }} />}
    </View>
  );
  if (!link || !userId || isGroup) return body;
  return <Pressable accessibilityRole="link" accessibilityLabel={`Open ${name}'s profile`} hitSlop={4} onPress={() => { tap(); router.push(`/player/${userId}` as never); }}>{body}</Pressable>;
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

/** Segmented control used across multiplayer screens. */
export function Segmented<T extends string>({ items, value, onChange }: { items: readonly { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={{ flexDirection: 'row', padding: 4, borderRadius: radius.pill, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
      {items.map((it) => (
        <Pressable key={it.id} accessibilityRole="tab" accessibilityState={{ selected: value === it.id }} onPress={() => { tap(); onChange(it.id); }}
          style={{ flex: 1, minWidth: 0, minHeight: 36, paddingHorizontal: 6, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: value === it.id ? colors.accent : 'transparent' }}>
          <Label v="bodyS" center color={value === it.id ? colors.textOnAccent : colors.textSecondary} style={{ alignSelf: 'stretch', fontFamily: value === it.id ? fonts.semibold : fonts.medium }}>{it.label}</Label>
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
