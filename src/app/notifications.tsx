import { router } from 'expo-router';
import { Platform, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Button, Card, Row, Screen, SectionHeader, Toggle, TopBar, Txt } from '@/components/ui';
import { GROUPS } from '@/data/community';
import { WEEKLY_CHALLENGE } from '@/data/content';
import { dateKey, lastDays } from '@/lib/dates';
import { askPermission } from '@/lib/reminders';
import { levelFromXp } from '@/lib/xp';
import { isDone, isScheduled, totalXp, useApp } from '@/store/app';
import { colors } from '@/theme';

const KINDS: { id: string; label: string; sub: string }[] = [
  { id: 'missions', label: 'Mission reminders', sub: 'Before each mission, and once if it’s still open' },
  { id: 'group', label: 'Accountability group', sub: 'When your group checks in' },
  { id: 'level', label: 'Level progress', sub: 'When you’re close to the next level' },
  { id: 'challenge', label: 'Challenges', sub: 'When a weekly challenge is almost done' },
  { id: 'friends', label: 'Friends’ wins', sub: 'Off by default' },
  { id: 'reading', label: 'Reading time', sub: 'At your planned reading time' },
];

/** In-app inbox built from your real progress, plus notification settings. */
export default function Notifications() {
  const s = useApp();
  const today = dateKey();
  const open = s.habits.filter((h) => isScheduled(h, today) && !isDone(s, h.id, today));
  const lv = levelFromXp(totalXp(s));
  const workouts = s.workouts.filter((w) => lastDays(7).includes(w.date)).length;
  const group = GROUPS.find((g) => s.groupIds.includes(g.id));
  const items: { icon: IconName; title: string; body: string; href: string }[] = [
    ...(open[0] ? [{ icon: 'target' as IconName, title: 'Your next mission is ready', body: open[0].title, href: '/' }] : []),
    ...(lv.toNext <= 60 ? [{ icon: 'bolt' as IconName, title: `${lv.toNext} XP to level ${lv.level + 1}`, body: 'One more mission could do it.', href: '/xp' }] : []),
    ...(workouts >= WEEKLY_CHALLENGE.target - 1 && workouts < WEEKLY_CHALLENGE.target ? [{ icon: 'flame' as IconName, title: 'Weekly challenge almost complete', body: `${workouts}/${WEEKLY_CHALLENGE.target} workouts`, href: '/quests' }] : []),
    ...(group ? [{ icon: 'users' as IconName, title: `${group.name} has checked in`, body: `${group.checkedIn} of ${group.members} members today`, href: `/group/${group.id}` }] : []),
  ];

  return (
    <Screen>
      <TopBar title="Notifications" />
      {items.length === 0 ? <Card><Txt v="bodyM" color={colors.textSecondary}>All caught up.</Txt></Card> : items.map((n) => (
        <Card key={n.title} onPress={() => router.push(n.href as never)}>
          <Row><Icon name={n.icon} size={18} color={colors.accentLight} /><View style={{ flex: 1 }}><Txt v="headingS">{n.title}</Txt><Txt v="bodyS" color={colors.textSecondary}>{n.body}</Txt></View></Row>
        </Card>
      ))}
      <SectionHeader title="What we send you" />
      <Card style={{ gap: 4 }}>
        {KINDS.map((k) => (
          <Row key={k.id} between style={{ paddingVertical: 6 }}>
            <View style={{ flex: 1, paddingRight: 12 }}><Txt v="bodyMStrong">{k.label}</Txt><Txt v="bodyS" color={colors.textTertiary}>{k.sub}</Txt></View>
            <Toggle label={k.label} value={!!s.prefs.notify[k.id]} onChange={(v) => s.setPrefs({ notify: { ...s.prefs.notify, [k.id]: v } })} />
          </Row>
        ))}
        <Txt v="bodyS" color={colors.textTertiary}>Quiet hours {s.prefs.quietStart}–{s.prefs.quietEnd}. No guilt messages, no fake urgency. Change per-mission reminders by holding a mission.</Txt>
      </Card>
      {Platform.OS !== 'web' && <Button label="Allow notifications" kind="secondary" onPress={askPermission} />}
    </Screen>
  );
}
