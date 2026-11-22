import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Icon } from '@/components/icon';
import { Button, Card, Chip, Empty, IconTile, Orb, Pill, Row, Screen, tap, TopBar, Txt } from '@/components/ui';
import { generatePlan, goalName, type PlanSection } from '@/lib/plan';
import { useApp } from '@/store/app';
import { colors, radius } from '@/theme';
import { duration } from '@/theme/motion';

const DIFF = { easy: 'EASY', medium: 'MEDIUM', hard: 'HARD' } as const;

function Section({ sec, onToggle }: { sec: PlanSection; onToggle: () => void }) {
  const [open, setOpen] = useState(false);
  const off = sec.status === 'rejected';
  return (
    <Card accent={off ? undefined : colors.accent} style={off ? { opacity: 0.55 } : undefined}>
      <Pressable onPress={() => { tap(); setOpen(!open); }} accessibilityRole="button" accessibilityState={{ expanded: open }}>
        <Row>
          <View style={{ flex: 1, gap: 4 }}>
            <Txt v="hudS" color={colors.accentLight}>{sec.title.toUpperCase()}</Txt>
            <Txt v="headingS">{sec.objective}</Txt>
          </View>
          <Icon name={open ? 'chevD' : 'chevR'} size={18} color={colors.textTertiary} />
        </Row>
      </Pressable>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        <Pill label={`~${Math.round(sec.minutesPerDay)} MIN/DAY`} />
        <Pill label={DIFF[sec.difficulty]} />
        {sec.program && <Pill label={sec.program.name.toUpperCase()} color={colors.accentLight} />}
      </Row>
      {open && (
        <View style={{ gap: 12 }}>
          <View style={{ gap: 6 }}>
            <Txt v="hudS" color={colors.textTertiary}>DAILY ACTIONS</Txt>
            {sec.actions.map((a) => (
              <Row key={a.id}>
                <IconTile icon={a.icon} color={colors.accentLight} size={32} />
                <View style={{ flex: 1 }}><Txt v="bodyMStrong">{a.title}</Txt><Txt v="bodyS" color={colors.textTertiary}>{a.detail} · {a.days.length === 7 ? 'daily' : `${a.days.length}×/week`} · {a.time}</Txt></View>
                <Txt v="hudS" color={colors.accentLight}>+{a.xp}</Txt>
              </Row>
            ))}
          </View>
          <View style={{ gap: 4 }}><Txt v="hudS" color={colors.textTertiary}>WEEKLY TARGETS</Txt>{sec.weekly.map((w) => <Txt key={w} v="bodyS" color={colors.textSecondary}>• {w}</Txt>)}</View>
          <View style={{ gap: 4 }}><Txt v="hudS" color={colors.textTertiary}>MILESTONES</Txt>{sec.milestones.map((m, i) => <Txt key={m} v="bodyS" color={colors.textSecondary}>{i + 1}. {m}</Txt>)}</View>
          <View style={{ gap: 4 }}><Txt v="hudS" color={colors.textTertiary}>HOW WE MEASURE IT</Txt><Txt v="bodyS" color={colors.textSecondary}>{sec.measures.join(' · ')}</Txt></View>
          {sec.books.length > 0 && <View style={{ gap: 4 }}><Txt v="hudS" color={colors.textTertiary}>READING</Txt>{sec.books.map((b) => <Txt key={b.id} v="bodyS" color={colors.textSecondary}>{b.title} — {b.author}</Txt>)}</View>}
          <Txt v="bodyS" color={colors.textTertiary}>Review: {sec.review}</Txt>
          {sec.note && <Txt v="bodyS" color={colors.accentLight}>{sec.note}</Txt>}
        </View>
      )}
      <Row gap={8}>
        <Chip label={off ? 'Rejected — tap to add back' : 'Included'} selected={!off} onPress={onToggle} />
      </Row>
    </Card>
  );
}

/** Plan review: after onboarding, and from the Plan tab ("Regenerate"). */
export default function YourPlan() {
  const s = useApp();
  const plan = s.plan;
  if (!plan) return <Screen><TopBar /><Empty icon="target" title="No plan yet" body="Answer a few questions to get a plan made for you." action="Start" onAction={() => router.replace('/about')} /></Screen>;
  const toggle = (id: string) => s.setPlan({ ...plan, sections: plan.sections.map((x) => (x.id === id ? { ...x, status: x.status === 'accepted' ? 'rejected' : 'accepted' } : x)) });
  const accepted = plan.sections.filter((x) => x.status === 'accepted');
  const actions = accepted.reduce((n, x) => n + x.actions.length, 0);
  const start = () => { s.applyPlan(); if (s.assessment) s.setProfile({ name: s.assessment.name.trim() || 'Friend', areas: s.assessment.goals, faith: s.assessment.faith, minutes: s.assessment.minutes }); router.replace(useApp.getState().promises.length ? '/' : '/promise'); };

  return (
    <Screen orbs={<Orb size={460} color="#FFFFFF" opacity={0.07} style={{ left: 60, top: -160 }} />} footer={<Button label={s.profile.onboarded ? 'Update my plan' : 'Start day 1'} disabled={!accepted.length} onPress={start} />}>
      <TopBar title="" />
      <Animated.View entering={FadeInDown.duration(duration.slow)} style={{ gap: 8 }}>
        <Txt v="hudS" color={colors.accentLight}>YOUR TRANSFORMATION PLAN</Txt>
        <Txt v="displayM">{s.assessment?.futureSelf ? `To become: “${s.assessment.futureSelf.slice(0, 80)}${s.assessment.futureSelf.length > 80 ? '…' : ''}”` : 'Built from your answers'}</Txt>
        <Txt v="bodyS" color={colors.textSecondary}>{plan.profileLine}</Txt>
        <Txt v="bodyS" color={colors.textSecondary}>Goals: {(s.assessment?.goals ?? []).map(goalName).join(', ')}{s.assessment?.customGoal ? `, ${s.assessment.customGoal}` : ''}</Txt>
      </Animated.View>
      <Card style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <View style={{ alignItems: 'center', flex: 1 }}><Txt v="hudL">{accepted.length}</Txt><Txt v="caption" color={colors.textTertiary}>AREAS</Txt></View>
        <View style={{ alignItems: 'center', flex: 1 }}><Txt v="hudL">{actions}</Txt><Txt v="caption" color={colors.textTertiary}>DAILY ACTIONS</Txt></View>
        <View style={{ alignItems: 'center', flex: 1 }}><Txt v="hudL">{s.assessment?.minutes ?? 0}</Txt><Txt v="caption" color={colors.textTertiary}>MIN / DAY</Txt></View>
      </Card>
      {plan.strengths.map((x) => <Txt key={x} v="bodyS" color={colors.textSecondary}>{x}</Txt>)}
      <View style={{ gap: 10 }}>{plan.sections.map((sec) => <Section key={sec.id} sec={sec} onToggle={() => toggle(sec.id)} />)}</View>
      <Row gap={10}>
        <Button label="Regenerate" kind="secondary" icon="refresh" style={{ flex: 1 }} onPress={() => s.assessment && s.setPlan(generatePlan(s.assessment))} />
        <Button label="Edit answers" kind="ghost" style={{ flex: 1 }} onPress={() => router.push('/about')} />
      </Row>
      <Txt v="caption" color={colors.textTertiary} center>Built on your phone from your answers. Every action can be edited later in the Plan tab.</Txt>
      <View style={{ height: 8, borderRadius: radius.sm }} />
    </Screen>
  );
}
