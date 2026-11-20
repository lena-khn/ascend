import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Icon } from '@/components/icon';
import { ProgressBar, Ring, StatTile } from '@/components/rpg';
import { Button, Card, Empty, Orb, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { CHALLENGES, WEEKLY_CHALLENGE } from '@/data/content';
import { addDays, daysBetween, dateKey, lastDays, prettyDate } from '@/lib/dates';
import { useApp } from '@/store/app';
import { colors, pillarColors } from '@/theme';

export default function ChallengeDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useApp();
  const c = CHALLENGES.find((x) => x.id === id);
  if (!c) return <Screen><TopBar /><Empty icon="flame" title="Challenge not found" body="Pick one from the list." /></Screen>;
  const mine = s.arc?.challengeId === c.id ? s.arc : null;

  if (!mine) {
    return (
      <Screen orbs={<Orb size={480} color={colors.accent} opacity={0.32} style={{ left: -80, top: -120 }} />} footer={<Button label={s.arc ? 'Switch to this challenge' : 'Write my contract'} onPress={() => router.push(`/contract?id=${c.id}`)} />}>
        <TopBar title="" />
        <Txt v="hudS" color={colors.accentLight}>{c.tag}</Txt>
        <Txt v="displayL">{c.name}</Txt>
        <Txt v="bodyL" color={colors.textSecondary}>{c.blurb}</Txt>
        <Row gap={10}>
          <StatTile value={String(c.days)} label="Days" />
          <StatTile value={`${(c.participants / 1000).toFixed(1)}K`} label="Joined" />
          <StatTile value={`+${c.reward.toLocaleString('en-US')}`} label="XP at the end" />
        </Row>
        <Card style={{ gap: 10 }}>
          <Txt v="headingS">How it works</Txt>
          {['Write your own contract: 3–6 rules that fit your life', 'Do daily check-ins with your accountability group', 'A new community challenge every week', 'Miss a day? Recover it. Consistency, not perfection', 'Finish and get your season certificate'].map((x, i) => (
            <Row key={x} gap={10} style={{ alignItems: 'flex-start' }}><Txt v="hudS" color={colors.accent} style={{ width: 16 }}>{i + 1}</Txt><Txt v="bodyM" color={colors.textSecondary} style={{ flex: 1 }}>{x}</Txt></Row>
          ))}
        </Card>
        <Txt v="caption" color={colors.textTertiary} center>Stop waiting for the perfect time. Start building yourself.</Txt>
      </Screen>
    );
  }

  const today = dateKey();
  const day = Math.min(mine.days, daysBetween(mine.startDate, today) + 1);
  const checkIns = s.checkIns.filter((x) => x.date >= mine.startDate);
  const checkedToday = checkIns.some((x) => x.date === today);
  const week = lastDays(7);
  const done = day >= mine.days;

  return (
    <Screen orbs={<Orb size={460} color={colors.accent} opacity={0.3} style={{ left: 60, top: -160 }} />}>
      <TopBar title={c.name} />
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Ring progress={day / mine.days} size={104}><Txt v="hudL">{day}</Txt><Txt v="caption" color={colors.textTertiary}>OF {mine.days}</Txt></Ring>
        <View style={{ flex: 1, gap: 4 }}>
          <Txt v="headingS">{done ? 'Season complete' : `Day ${day} of your arc`}</Txt>
          <Txt v="bodyS" color={colors.textSecondary}>Started {prettyDate(mine.startDate)} · ends {prettyDate(addDays(mine.startDate, mine.days - 1))}</Txt>
          {mine.why && <Txt v="bodyS" color={colors.textSecondary}>“{mine.why}”</Txt>}
        </View>
      </Card>
      {done ? (
        <Button label="View my certificate" onPress={() => router.push('/certificate')} />
      ) : (
        <Button label={checkedToday ? 'Checked in today ✓' : 'Daily check-in'} kind={checkedToday ? 'secondary' : 'primary'} onPress={() => router.push('/check-in')} />
      )}
      <SectionHeader title="My contract" action="Edit" onAction={() => router.push(`/contract?id=${c.id}`)} />
      <View style={{ gap: 8 }}>
        {mine.rules.map((r) => (
          <Card key={r.id} style={{ paddingVertical: 12 }}>
            <Row>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: pillarColors[r.pillar] }} />
              <Txt v="bodyM" style={{ flex: 1 }}>{r.text}</Txt>
              <Txt v="hudS" color={colors.textTertiary}>{r.perWeek}×/WK</Txt>
            </Row>
          </Card>
        ))}
      </View>
      <SectionHeader title="This week’s community challenge" />
      <Card accent={colors.accent} onPress={() => router.push('/quests')}>
        <Txt v="headingS">{WEEKLY_CHALLENGE.title}</Txt>
        <Txt v="bodyS" color={colors.textSecondary}>{WEEKLY_CHALLENGE.participants.toLocaleString('en-US')} people · +{WEEKLY_CHALLENGE.reward} XP</Txt>
      </Card>
      <SectionHeader title="Check-ins" action={`${checkIns.length} total`} />
      <Card>
        <Row between>
          {week.map((d) => {
            const ok = checkIns.some((x) => x.date === d);
            return <View key={d} style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: ok ? colors.accent : colors.bgRaised }}>{ok && <Icon name="check" size={14} color={colors.textOnAccent} strokeWidth={3} />}</View>;
          })}
        </Row>
        <ProgressBar progress={checkIns.filter((x) => week.includes(x.date)).length / 7} height={6} />
      </Card>
      <Button label="Open the Winter Arc community" kind="secondary" icon="users" onPress={() => router.push('/community/camp')} />
      <Button label="Leave challenge" kind="ghost" onPress={() => { s.leaveArc(); router.back(); }} />
    </Screen>
  );
}
