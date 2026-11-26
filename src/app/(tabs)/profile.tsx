import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Avatar, ProgressBar, RankBadge, Ring } from '@/components/rpg';
import { StarterMarks } from '@/components/starter';
import { Card, Row, Screen, Txt, tap } from '@/components/ui';
import { PATHS } from '@/data/content';
import { levelFromXp } from '@/lib/xp';
import { rankOf, streak, totalXp, useApp } from '@/store/app';
import { prettyDate } from '@/lib/dates';
import { useAuth } from '@/lib/session';
import { colors, fonts, radius } from '@/theme';

export default function Profile() {
  const s = useApp();
  const username = useAuth().profile?.username;
  const total = totalXp(s);
  const lv = levelFromXp(total);
  const { rank } = rankOf(s);
  const paths = PATHS.filter((p) => s.profile.paths.includes(p.id));
  const spiritual = s.profile.areas.includes('spiritual') || !!s.profile.faith;

  // Profile holds what belongs to you. Habits, goals and your plan live in Journey, stats in Progress, people in Community.
  type Item = { icon: IconName; title: string; sub: string; href: string };
  const groups: { title: string; items: Item[] }[] = [
    { title: 'You', items: [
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
  const premium = s.profile.premium;

  return (
    <Screen tabs>
      {/* Identity: the avatar sits inside its level ring, so level shows once, where the eye lands */}
      <View style={{ alignItems: 'center', gap: 8, paddingTop: 8 }}>
        <View style={{ alignItems: 'center' }}>
          <Ring progress={lv.progress} size={108} stroke={4}>
            <Avatar name={s.profile.name || 'You'} size={88} />
          </Ring>
          <View style={{ marginTop: -14, minHeight: 26, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: colors.accent, borderWidth: 3, borderColor: colors.bgBase, justifyContent: 'center' }}>
            <Txt v="caption" allowFontScaling={false} color={colors.textOnAccent} style={{ fontFamily: fonts.bold }}>LV {lv.level}</Txt>
          </View>
        </View>
        <Txt v="displayM" center numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ alignSelf: 'stretch' }}>{s.profile.name || 'You'}</Txt>
        {username && (
          <Pressable accessibilityRole="button" accessibilityLabel={`Your username is @${username}. Change it`} hitSlop={6} onPress={() => { tap(); router.push('/public-profile' as never); }}>
            <Txt v="bodyS" color={colors.textSecondary} center>@{username}</Txt>
          </Pressable>
        )}
        <Row gap={8} style={{ maxWidth: '100%', justifyContent: 'center' }}>
          <RankBadge name={rank.name} />
          <Txt v="bodyS" color={colors.textSecondary} numberOfLines={1} style={{ flexShrink: 1 }}>{paths.map((p) => p.name).join(' · ') || 'Your own path'}</Txt>
        </Row>
      </View>

      {/* Three numbers and the road to the next level */}
      <View style={{ gap: 14, padding: 16, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
        <Row>
          {[
            { v: String(lv.level), l: 'Level' },
            { v: total.toLocaleString('en-US'), l: 'Total XP' },
            { v: String(streak(s)), l: 'Day streak' },
          ].map((x, i) => (
            <View key={x.l} style={{ flex: 1, alignItems: 'center', gap: 2, borderLeftWidth: i ? 1 : 0, borderLeftColor: colors.borderSubtle }}>
              <Txt v="hudL" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ fontSize: 24, lineHeight: 28 }}>{x.v}</Txt>
              <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{x.l}</Txt>
            </View>
          ))}
        </Row>
        <View style={{ gap: 6 }}>
          <ProgressBar progress={lv.progress} height={6} />
          <Row between gap={8}>
            <Txt v="caption" color={colors.textSecondary} numberOfLines={1}>{lv.toNext.toLocaleString('en-US')} XP to level {lv.level + 1}</Txt>
            <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{Math.round(lv.progress * 100)}%</Txt>
          </Row>
        </View>
      </View>

      <StarterMarks />

      {s.arc && (
        <Card>
          <Txt v="hudS" color={colors.accentLight}>MY COMMITMENTS</Txt>
          {s.arc.rules.slice(0, 4).map((r) => (
            <Row key={r.id} gap={8}><Icon name="check" size={14} color={colors.accent} /><Txt v="bodyS" style={{ flex: 1 }}>{r.text}</Txt></Row>
          ))}
        </Card>
      )}

      {/* Premium: one compact row, never louder than your own progress */}
      <Pressable accessibilityRole="button" accessibilityLabel={premium ? 'Manage ASCEND Premium' : 'See ASCEND Premium'} onPress={() => { tap(); router.push(premium ? '/subscription' : '/premium'); }}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder, opacity: pressed ? 0.85 : 1 })}>
        <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="crown" size={20} color={colors.textOnAccent} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Txt v="bodyMStrong" numberOfLines={1}>ASCEND Premium</Txt>
          <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{premium ? `${premium.plan === 'annual' ? 'Yearly' : 'Monthly'} · renews ${prettyDate(premium.renews)}` : 'Unlimited habits and goals'}</Txt>
        </View>
        <View style={{ minHeight: 32, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: premium ? colors.bgElevated : colors.accent, justifyContent: 'center' }}>
          <Txt v="bodyS" numberOfLines={1} maxFontSizeMultiplier={1.15} color={premium ? colors.textPrimary : colors.textOnAccent} style={{ fontFamily: fonts.semibold }}>{premium ? 'Manage' : 'See Premium'}</Txt>
        </View>
      </Pressable>

      {/* Settings-style groups: one card per group, rows divided by hairlines */}
      {groups.map((g) => (
        <View key={g.title} style={{ gap: 8 }}>
          <Txt v="hudS" color={colors.textTertiary} style={{ paddingHorizontal: 4 }}>{g.title.toUpperCase()}</Txt>
          <View style={{ borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder, overflow: 'hidden' }}>
            {g.items.map((i, n) => (
              <Pressable key={i.title} accessibilityRole="button" accessibilityLabel={i.title} accessibilityHint={i.sub} onPress={() => { tap(); router.push(i.href as never); }}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: pressed ? colors.bgElevated : 'transparent', borderTopWidth: n ? 1 : 0, borderTopColor: colors.borderSubtle })}>
                <View style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name={i.icon} size={17} color={colors.textPrimary} />
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                  <Txt v="bodyMStrong" numberOfLines={1}>{i.title}</Txt>
                  <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{i.sub}</Txt>
                </View>
                <Icon name="chevR" size={16} color={colors.textTertiary} />
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </Screen>
  );
}
