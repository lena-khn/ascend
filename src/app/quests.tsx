import { router } from 'expo-router';
import { View } from 'react-native';

import { ProgressBar } from '@/components/rpg';
import { Button, Card, IconTile, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { DAILY_QUESTS, WEEKLY_CHALLENGE } from '@/data/content';
import { dateKey, lastDays } from '@/lib/dates';
import { XP } from '@/lib/xp';
import { useApp } from '@/store/app';
import { colors, pillarColors } from '@/theme';

export default function Quests() {
  const s = useApp();
  const today = dateKey();
  const habitsToday = Object.values(s.completions).filter((l) => l.includes(today)).length;
  const pri = s.tasks.filter((t) => t.date === today && t.priority === 'high');
  const progress: Record<string, number> = {
    'q-habits': Math.min(3, habitsToday),
    'q-priority': pri.length > 0 && pri.every((t) => t.done) ? 1 : 0,
    'q-checkin': s.checkIns.some((c) => c.date === today) ? 1 : 0,
  };
  const week = lastDays(7);
  const workouts = s.habits.filter((h) => h.pillar === 'body').reduce((a, h) => a + (s.completions[h.id] ?? []).filter((d) => week.includes(d)).length, 0);
  const claimed = (id: string) => s.xp.some((e) => e.ref === `quest:${id}:${today}`);
  // Quests pay out once per day through the same capped award as everything else.
  const claim = (id: string, title: string) => s.claimReward(`quest:${id}:${today}`, XP.quest, title, 'quest');
  const weekRef = `weekly:${week[0]}`;
  const weeklyClaimed = s.xp.some((e) => e.ref === weekRef);

  return (
    <Screen>
      <TopBar title="Quests" />
      <SectionHeader title="Daily quests" action="Resets at midnight" />
      <View style={{ gap: 8 }}>
        {DAILY_QUESTS.map((q) => {
          const p = progress[q.id] ?? 0;
          const complete = p >= q.target;
          return (
            <Card key={q.id} accent={complete ? colors.accent : undefined}>
              <Row>
                <IconTile icon={q.icon} color={pillarColors[q.pillar]} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt v="headingS">{q.title}</Txt>
                  <Txt v="bodyS" color={colors.textTertiary}>{Math.min(p, q.target)} / {q.target} {q.unit}</Txt>
                </View>
                {complete ? (
                  claimed(q.id) ? <Txt v="hudS" color={colors.accent}>CLAIMED</Txt> : <Button label={`+${XP.quest} XP`} style={{ height: 36, paddingHorizontal: 14 }} onPress={() => claim(q.id, q.title)} />
                ) : <Txt v="hudS" color={colors.textSecondary}>+{XP.quest} XP</Txt>}
              </Row>
              <ProgressBar progress={p / q.target} height={6} />
            </Card>
          );
        })}
      </View>

      <SectionHeader title="Weekly challenge" />
      <Card accent={colors.accent}>
        <Txt v="hudS" color={colors.accentLight}>COMMUNITY · {WEEKLY_CHALLENGE.participants.toLocaleString('en-US')} JOINED</Txt>
        <Txt v="headingL">{WEEKLY_CHALLENGE.title}</Txt>
        <Txt v="bodyS" color={colors.textSecondary}>{WEEKLY_CHALLENGE.detail}</Txt>
        <Row between><Txt v="hudM">{Math.min(workouts, WEEKLY_CHALLENGE.target)} / {WEEKLY_CHALLENGE.target}</Txt><Txt v="hudS" color={colors.accent}>+{WEEKLY_CHALLENGE.reward} XP</Txt></Row>
        <ProgressBar progress={workouts / WEEKLY_CHALLENGE.target} />
        {!s.weeklyChallengeJoined ? <Button label="Join this week" onPress={s.joinWeeklyChallenge} />
          : workouts >= WEEKLY_CHALLENGE.target && !weeklyClaimed ? <Button label={`Claim +${WEEKLY_CHALLENGE.reward} XP`} onPress={() => s.claimReward(weekRef, WEEKLY_CHALLENGE.reward, WEEKLY_CHALLENGE.title, 'weekly')} />
            : <Button label="Share progress in #training" kind="secondary" onPress={() => router.push('/community/camp')} />}
      </Card>
      <Txt v="caption" color={colors.textTertiary} center>Rest days count as training. Never push through pain to finish a quest.</Txt>
    </Screen>
  );
}
