import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { PlayerAvatar } from '@/components/player-portrait';
import { StarterMarks } from '@/components/starter';
import { Eyebrow, Row, Screen, Txt, tap } from '@/components/ui';
import { PATHS } from '@/data/content';
import { levelFromXp } from '@/lib/xp';
import { rankOf, streak, totalXp, useApp } from '@/store/app';
import { dateKey, daysBetween, prettyDate } from '@/lib/dates';
import { useAuth } from '@/lib/session';
import { colors } from '@/theme';

export default function Profile() {
  const s = useApp();
  const username = useAuth().profile?.username;
  const total = totalXp(s);
  const lv = levelFromXp(total);
  const { rank } = rankOf(s);
  const paths = PATHS.filter((p) => s.profile.paths.includes(p.id));
  const spiritual = s.profile.areas.includes('spiritual') || !!s.profile.faith;

  // Profile holds what belongs to you. Habits, goals and your plan live in Journey, stats in Progress, people in Community.
  type Item = { icon: IconName; title: string; sub: string; href: string; accent?: boolean };
  const premium = s.profile.premium;
  const newPlayer = Object.keys(s.achievements).length < 6 && (!s.profile.joinedAt || daysBetween(dateKey(new Date(s.profile.joinedAt)), dateKey()) < 21);
  const groups: { title: string; items: Item[] }[] = [
    { title: 'You', items: [
      { icon: 'crown', title: 'ASCEND Premium', sub: premium ? `${premium.plan === 'annual' ? 'Yearly' : 'Monthly'} · ${premium.willRenew === false ? 'ends' : 'renews'} ${prettyDate(premium.renews)}` : 'Insights, no limits, Sovereign items', href: premium ? '/subscription' : '/premium', accent: true },
      { icon: 'pen', title: 'My transformation', sub: 'Promise, proof, photos, letters', href: '/transformation' },
      { icon: 'user', title: 'Character', sub: 'Crest, title, frames, effects', href: '/character' },
      ...(spiritual ? [{ icon: 'heart' as IconName, title: 'Spiritual growth', sub: 'Private journey', href: '/spiritual' }] : []),
    ] },
    { title: 'Account', items: [
      { icon: 'eye', title: 'Public profile', sub: 'Username, who can message you', href: '/public-profile' },
      { icon: 'bell', title: 'Notifications & reminders', sub: 'Inbox, reminder times, quiet hours', href: '/notifications' },
      { icon: 'settings', title: 'Settings & privacy', sub: 'Sounds, privacy, account', href: '/settings' },
    ] },
  ];

  return (
    <Screen tabs>
      {/* Identity, small: your face, name and standing. The full character is one tap away; Home
          already shows him large, so Profile doesn't repeat the banner. */}
      <Pressable accessibilityRole="button" accessibilityLabel={`${s.profile.name || 'You'}, ${rank.name}, level ${lv.level}. Open your character`} onPress={() => { tap(); router.push('/character'); }}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 16, paddingTop: 8, paddingBottom: 4, opacity: pressed ? 0.75 : 1 })}>
        <PlayerAvatar size={72} />
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <Txt v="displayM" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{s.profile.name || 'You'}</Txt>
          <Txt v="bodyS" color={colors.textSecondary} numberOfLines={1}>{[rank.name, `Level ${lv.level}`, username ? `@${username}` : null].filter(Boolean).join(' · ')}</Txt>
        </View>
        <Icon name="chevR" size={16} color={colors.textTertiary} />
      </Pressable>

      {/* Lifetime numbers: no box, one hairline */}
      <Row gap={0} style={{ borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong, paddingVertical: 14 }}>
        {[
          { v: total.toLocaleString('en-US'), l: 'Total XP' },
          { v: String(Math.max(s.bestStreak, streak(s))), l: 'Best streak' },
          { v: String(Object.keys(s.achievements).length), l: 'Achievements' },
        ].map((x) => (
          <View key={x.l} style={{ flex: 1, gap: 2 }}>
            <Txt v="hudM" numberOfLines={1}>{x.v}</Txt>
            <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{x.l}</Txt>
          </View>
        ))}
      </Row>
      {paths.length > 0 && <Txt v="bodyS" color={colors.textTertiary} numberOfLines={2} style={{ marginTop: -4 }}>Paths: {paths.map((p) => p.name).join(' · ')}</Txt>}

      {/* The first marks are a beginner's path: only while they're still new here. */}
      {newPlayer && <StarterMarks compact />}

      {s.arc && (
        <View style={{ gap: 10 }}>
          <Eyebrow text="My commitments" />
          {s.arc.rules.slice(0, 4).map((r) => (
            <Row key={r.id} gap={8}><Icon name="check" size={14} color={colors.steel} /><Txt v="bodyS" style={{ flex: 1 }}>{r.text}</Txt></Row>
          ))}
        </View>
      )}

      {/* Settings-style groups: plain rows divided by hairlines */}
      {groups.map((g) => (
        <View key={g.title} style={{ marginTop: 8 }}>
          <Txt v="hudS" color={colors.textSecondary} style={{ letterSpacing: 1.4, marginBottom: 4 }}>{g.title.toUpperCase()}</Txt>
          {g.items.map((i) => (
            <Pressable key={i.title} accessibilityRole="button" accessibilityLabel={i.title} accessibilityHint={i.sub} onPress={() => { tap(); router.push(i.href as never); }}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong, opacity: pressed ? 0.6 : 1 })}>
              <Icon name={i.icon} size={18} color={i.accent ? colors.steel : colors.textSecondary} />
              <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                <Txt v="bodyMStrong" numberOfLines={1}>{i.title}</Txt>
                <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{i.sub}</Txt>
              </View>
              <Icon name="chevR" size={14} color={colors.textTertiary} />
            </Pressable>
          ))}
        </View>
      ))}
    </Screen>
  );
}
