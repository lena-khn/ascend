import { router } from 'expo-router';
import { Alert, Platform, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { ProgressBar } from '@/components/rpg';
import { Button, Card, Empty, IconTile, Orb, Pill, Row, Screen, TopBar, Txt } from '@/components/ui';
import { bossById } from '@/data/bosses';
import { addDays, dateKey, prettyDate } from '@/lib/dates';
import { coachNote, planActions, planDoneThisWeek, planMinutes, planState, planTitle, planWeek } from '@/lib/plan-setup';
import { useApp } from '@/store/app';
import { colors } from '@/theme';
import { duration } from '@/theme/motion';

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const daysLabel = (d: number[]) => (d.length === 7 ? 'Every day' : d.length === 5 && [1, 2, 3, 4, 5].every((x) => d.includes(x)) ? 'Weekdays' : [1, 2, 3, 4, 5, 6, 0].filter((x) => d.includes(x)).map((x) => DAY[x]).join(' · '));

function confirm(title: string, body: string, ok: string, run: () => void) {
  if (Platform.OS === 'web') { if (window.confirm(`${title}\n\n${body}`)) run(); return; }
  Alert.alert(title, body, [{ text: 'Cancel', style: 'cancel' }, { text: ok, onPress: run }]);
}

/** My Development Plan: what's in it, how it's going, and every way to change it. Never opens onboarding. */
export default function YourPlan() {
  const s = useApp();
  const plan = s.plan;
  const st = planState(s);
  const today = dateKey();
  const create = () => router.push({ pathname: '/plan-setup', params: { mode: 'create' } } as never);
  const edit = () => router.push({ pathname: '/plan-setup', params: { mode: 'edit' } } as never);

  if (!plan) {
    return (
      <Screen>
        <TopBar title="My plan" />
        <Empty icon="target" title={st.setupInProgress ? 'Your plan is half done' : 'No plan yet'} body="Choose your focus, time and goals, and ASCEND builds a realistic plan around them." action={st.setupInProgress ? 'Continue setup' : 'Create my plan'} onAction={create} />
      </Screen>
    );
  }

  const paused = plan.status === 'paused';
  const actions = planActions(plan);
  const minutes = planMinutes(plan);
  const w = planWeek(plan, today);
  const done = planDoneThisWeek(s, today);
  const target = plan.weeklyTarget ?? 0;
  const note = coachNote(plan, s.prefs.tone, done, today);
  const goal = s.goals.find((g) => plan.id && g.planId === plan.id);
  const boss = plan.challengeId ? bossById(plan.challengeId) : undefined;
  const inBoss = boss ? s.bosses[boss.id] : undefined;
  const live = s.habits.filter((h) => h.mission && !h.archivedAt);

  const pause = () => confirm('Pause your plan?', 'Plan missions are paused, so no days count as missed. Your streaks, XP and history are kept. Resume any time.', 'Pause plan', () => s.pausePlan());

  return (
    <Screen orbs={<Orb size={460} color="#FFFFFF" opacity={0.07} style={{ left: 60, top: -160 }} />}>
      <TopBar title="My plan" />
      <Animated.View entering={FadeInDown.duration(duration.slow)} style={{ gap: 8 }}>
        <Row gap={8}>
          <Pill label={paused ? 'PAUSED' : 'ACTIVE'} color={paused ? colors.textSecondary : colors.success} />
          {w && <Pill label={w.finished ? 'FINISHED' : `WEEK ${w.week} OF ${w.of}`} />}
        </Row>
        <Txt v="displayM">{planTitle(plan)}</Txt>
        <Txt v="bodyS" color={colors.textSecondary}>{plan.prefs?.customGoal ? `Towards: ${plan.prefs.customGoal}` : plan.profileLine}</Txt>
      </Animated.View>

      {note && (
        <Card style={{ gap: 6 }}>
          <Txt v="caption" color={colors.textTertiary}>Your coach</Txt>
          <Txt v="bodyM">{note}</Txt>
        </Card>
      )}

      <Card style={{ gap: 10 }}>
        <Row between><Txt v="headingS">This week</Txt><Txt v="bodyS" color={colors.textSecondary}>{target ? `${done} of ${target} missions` : `${done} missions`}</Txt></Row>
        <ProgressBar progress={target ? Math.min(1, done / target) : 0} height={8} color={colors.accent} />
        {w && <ProgressBar progress={Math.min(1, w.week / w.of)} height={3} />}
        {w && <Txt v="caption" color={colors.textTertiary}>Plan: week {w.week} of {w.of}{plan.startDate ? ` · ends ${prettyDate(addDays(plan.startDate, w.of * 7))}` : ''}</Txt>}
      </Card>

      <Card style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        {[[String(actions.length), 'DAILY ACTIONS'], [String(minutes), 'MIN / DAY'], [String(plan.sections.filter((x) => x.status === 'accepted').length), 'AREAS']].map(([v, k]) => (
          <View key={k} style={{ alignItems: 'center', flex: 1 }}><Txt v="hudL">{v}</Txt><Txt v="caption" color={colors.textTertiary}>{k}</Txt></View>
        ))}
      </Card>

      <Card style={{ gap: 12 }}>
        <Row between><Txt v="headingS">Missions</Txt><Txt v="caption" color={colors.textTertiary}>In Habits and on Home</Txt></Row>
        {live.map((h) => (
          <Row key={h.id}>
            <IconTile icon={h.icon} color={colors.accentLight} size={34} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt v="bodyMStrong" numberOfLines={1} onPress={() => router.push(`/habit/${h.id}`)}>{h.title}</Txt>
              <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{daysLabel(h.days)} · {h.time}{h.minutes ? ` · ${h.minutes} min` : ''}</Txt>
            </View>
          </Row>
        ))}
        {live.length === 0 && <Txt v="bodyS" color={colors.textSecondary}>No missions yet. Edit your plan to add some.</Txt>}
      </Card>

      {(plan.timeline ?? []).length > 0 && (
        <Card style={{ gap: 8 }} onPress={goal ? () => router.push(`/goal/${goal.id}`) : undefined}>
          <Txt v="headingS">Milestones</Txt>
          {plan.timeline!.map((m) => <Txt key={`${m.week}-${m.title}`} v="bodyS" color={w && m.week < w.week ? colors.textTertiary : colors.textSecondary}>Week {m.week} · {m.title}</Txt>)}
          {goal && <Txt v="caption" color={colors.accentLight}>Track it in Journey → Goals</Txt>}
        </Card>
      )}

      {boss && (
        <Card style={{ gap: 6 }} onPress={() => router.push(`/boss/${boss.id}` as never)}>
          <Txt v="caption" color={colors.textTertiary}>{inBoss ? (inBoss.wonAt ? 'Challenge won' : 'Your challenge') : 'Suggested challenge'}</Txt>
          <Txt v="headingS">{boss.name}</Txt>
          <Txt v="bodyS" color={colors.textSecondary}>{boss.objective}</Txt>
        </Card>
      )}

      <View style={{ gap: 10 }}>
        <Button label="Edit my plan" icon="edit" onPress={edit} />
        <Row gap={10}>
          <Button label={paused ? 'Resume plan' : 'Pause plan'} kind="secondary" icon={paused ? 'play' : 'pause'} style={{ flex: 1 }} onPress={paused ? () => s.resumePlan() : pause} />
          <Button label="New plan" kind="secondary" icon="plus" style={{ flex: 1 }} onPress={create} />
        </Row>
      </View>
      <Txt v="caption" color={colors.textTertiary} center>Changing or replacing your plan never deletes habits, completed missions, XP, streaks or achievements.</Txt>
      {s.planHistory.length > 0 && <Txt v="caption" color={colors.textTertiary} center>{s.planHistory.length} earlier plan{s.planHistory.length === 1 ? '' : 's'} kept in your history.</Txt>}
    </Screen>
  );
}
