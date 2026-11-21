import { router } from 'expo-router';
import { View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Avatar, LevelBadge, RankBadge, XPBar } from '@/components/rpg';
import { Button, Card, IconTile, Orb, Row, Screen, Txt } from '@/components/ui';
import { PATHS } from '@/data/content';
import { levelFromXp } from '@/lib/xp';
import { rankOf, streak, totalXp, useApp } from '@/store/app';
import { colors } from '@/theme';

export default function Profile() {
  const s = useApp();
  const total = totalXp(s);
  const { level } = levelFromXp(total);
  const { rank } = rankOf(s);
  const paths = PATHS.filter((p) => s.profile.paths.includes(p.id));
  const spiritual = s.profile.areas.includes('spiritual') || !!s.profile.faith;

  const items: { icon: IconName; title: string; sub: string; href: string }[] = [
    { icon: 'user', title: 'Character', sub: 'Crest, title, cosmetics, attributes', href: '/character' },
    { icon: 'chart', title: 'Skill tree', sub: 'Ten real-life paths', href: '/tree' },
    { icon: 'swords', title: 'Boss challenges', sub: 'Big goals in stages', href: '/bosses' },
    { icon: 'flag', title: 'Quest log', sub: 'Daily, weekly, main and side quests', href: '/quests' },
    { icon: 'target', title: 'My plan', sub: 'Review or regenerate', href: '/your-plan' },
    { icon: 'bell', title: 'Notifications', sub: 'Reminders and quiet hours', href: '/notifications' },
    { icon: 'flame', title: 'Winter Arc & challenges', sub: s.arc ? 'Your contract and check-ins' : 'Join a season', href: s.arc ? `/challenge/${s.arc.challengeId}` : '/challenges' },
    { icon: 'users', title: 'Multiplayer', sub: 'Rankings, guilds, friends, servers', href: '/community' },
    { icon: 'message', title: 'Messages', sub: 'Chats and requests', href: '/messages' },
    { icon: 'eye', title: 'Public profile', sub: 'Username, sharing, who can message you', href: '/public-profile' },
    { icon: 'star', title: 'Achievements', sub: `${Object.keys(s.achievements).length} unlocked`, href: '/achievements' },
    { icon: 'sparkles', title: 'Game Master', sub: 'Next best mission, plan help', href: '/coach' },
    ...(spiritual ? [{ icon: 'heart' as IconName, title: 'Spiritual growth', sub: 'Private journey', href: '/spiritual' }] : []),
    { icon: 'settings', title: 'Settings & privacy', sub: 'Notifications, privacy, account', href: '/settings' },
  ];

  return (
    <Screen tabs orbs={<Orb size={460} color={colors.accent} opacity={0.3} style={{ left: -80, top: -160 }} />}>
      <View style={{ alignItems: 'center', gap: 10, paddingTop: 8 }}>
        <Avatar name={s.profile.name || 'You'} size={88} highlight />
        <Txt v="displayM">{s.profile.name || 'You'}</Txt>
        <Row gap={8}><RankBadge name={rank.name} /><Txt v="bodyS" color={colors.textSecondary}>{paths.map((p) => p.name).join(' · ') || 'Your own path'}</Txt></Row>
      </View>

      <Card>
        <Row gap={14}>
          <LevelBadge level={level} />
          <View style={{ flex: 1 }}><XPBar total={total} /></View>
        </Row>
        <Row between>
          <Txt v="bodyS" color={colors.textSecondary}>{total.toLocaleString('en-US')} XP total</Txt>
          <Txt v="bodyS" color={colors.textSecondary}>{streak(s)}-day streak</Txt>
        </Row>
      </Card>

      {s.arc && (
        <Card>
          <Txt v="hudS" color={colors.accentLight}>MY COMMITMENTS</Txt>
          {s.arc.rules.slice(0, 4).map((r) => (
            <Row key={r.id} gap={8}><Icon name="check" size={14} color={colors.accent} /><Txt v="bodyS" style={{ flex: 1 }}>{r.text}</Txt></Row>
          ))}
        </Card>
      )}

      <Card accent={colors.accent}>
        <Row>
          <IconTile icon="crown" color={colors.accent} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt v="headingS">{s.profile.premium ? 'ASCEND Premium' : 'Unlock your next level'}</Txt>
            <Txt v="bodyS" color={colors.textSecondary}>{s.profile.premium ? `${s.profile.premium.plan === 'annual' ? 'Annual' : 'Monthly'} · renews ${s.profile.premium.renews}` : 'AI coach, programs, deeper stats'}</Txt>
          </View>
        </Row>
        <Button label={s.profile.premium ? 'Manage subscription' : 'See Premium'} kind={s.profile.premium ? 'secondary' : 'primary'} onPress={() => router.push(s.profile.premium ? '/subscription' : '/premium')} />
      </Card>

      <View style={{ gap: 8 }}>
        {items.map((i) => (
          <Card key={i.title} onPress={() => router.push(i.href as never)} style={{ paddingVertical: 12 }}>
            <Row>
              <IconTile icon={i.icon} color={colors.accent} />
              <View style={{ flex: 1, gap: 2 }}><Txt v="headingS">{i.title}</Txt><Txt v="bodyS" color={colors.textTertiary}>{i.sub}</Txt></View>
              <Icon name="chevR" size={18} color={colors.textTertiary} />
            </Row>
          </Card>
        ))}
      </View>
    </Screen>
  );
}
