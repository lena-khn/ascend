import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { LeaderRow } from '@/components/rpg';
import { Card, Chip, Row, Screen, TopBar, Txt } from '@/components/ui';
import { FRIENDS, LEADERS } from '@/data/content';
import { levelFromXp } from '@/lib/xp';
import { lastDays } from '@/lib/dates';
import { fetchWeeklyBoard, useSession } from '@/lib/sync';
import { streak, useApp } from '@/store/app';
import { colors } from '@/theme';

export default function Leaderboard() {
  const s = useApp();
  const [scope, setScope] = useState<'global' | 'friends' | 'country'>('global');
  const [period, setPeriod] = useState<'week' | 'month'>('week');
  const days = lastDays(period === 'week' ? 7 : 30);
  const myXp = s.xp.filter((e) => days.includes(e.date)).reduce((a, e) => a + e.amount, 0);
  const pool = scope === 'friends' ? FRIENDS : scope === 'country' ? LEADERS.filter((l) => l.country === 'PK') : LEADERS;
  const scale = period === 'week' ? 0.25 : 1;
  const session = useSession();
  const [live, setLive] = useState<{ id: string; name: string; xp: number }[] | null>(null);
  useEffect(() => { if (session) fetchWeeklyBoard().then(setLive); }, [session]);
  const sample = [...pool.map((p) => ({ name: p.name, xp: Math.round(p.xp * scale), meta: `LV ${p.level} · ${p.streak}-day streak`, you: false })),
    { name: s.profile.name || 'You', xp: myXp, meta: `LV ${levelFromXp(s.xp.reduce((a, e) => a + e.amount, 0)).level} · ${streak(s)}-day streak`, you: true }]
    .sort((a, b) => b.xp - a.xp);
  // Real weekly board (server-checked XP) when signed in; the sample board otherwise.
  const useLive = live !== null && live.length > 0 && scope === 'global' && period === 'week';
  const rows = useLive ? live!.map((r) => ({ name: r.name || 'Member', xp: r.xp, meta: 'This week', you: r.id === session?.user.id })) : sample;

  return (
    <Screen>
      <TopBar title="Leaderboard" />
      <Row gap={8}>
        <Chip label="Global" selected={scope === 'global'} onPress={() => setScope('global')} />
        <Chip label="Friends" selected={scope === 'friends'} onPress={() => setScope('friends')} />
        <Chip label="Country" selected={scope === 'country'} onPress={() => setScope('country')} />
      </Row>
      <Row gap={8}>
        <Chip label="This week" selected={period === 'week'} onPress={() => setPeriod('week')} />
        <Chip label="This month" selected={period === 'month'} onPress={() => setPeriod('month')} />
      </Row>
      <Card style={{ gap: 6 }}>
        <Txt v="headingS">Ranked by real progress</Txt>
        <Txt v="bodyS" color={colors.textSecondary}>Weekly XP is capped at 300 a day, so the top spots go to the most consistent people, not the ones online the longest. Spiritual activity is never ranked.</Txt>
      </Card>
      <View style={{ gap: 8 }}>
        {rows.map((r, i) => <LeaderRow key={r.name + i} rank={i + 1} name={r.name} meta={r.meta} xp={r.xp} you={r.you} />)}
      </View>
      <Txt v="caption" color={colors.textTertiary} center>{useLive ? 'Live board. ' : 'Sample players shown until you sign in. '}Hide yourself any time in Settings → Privacy.</Txt>
    </Screen>
  );
}
