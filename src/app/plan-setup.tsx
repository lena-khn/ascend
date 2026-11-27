import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { FocusTile, GoalChip, NumberTile, PlanOption, PlanProgress, PlanQuestion, TileGrid } from '@/components/plan-setup';
import { Button, Card, Chip, IconButton, IconTile, Input, Label, Row, Screen, success, tap, Toggle, Txt } from '@/components/ui';
import { bossById } from '@/data/bosses';
import { addDays, dateKey, prettyDate } from '@/lib/dates';
import {
  actionCap, areaById, assessmentFor, buildDevelopmentPlan, goalOptions, MINUTE_STOPS, PLAN_AREAS, PLAN_DURATIONS, planActions, planMinutes, prefsFrom, toggleSection,
  type CoachTone, type PlanLevel, type PlanPrefs, type PlanSetup,
} from '@/lib/plan-setup';
import { useApp } from '@/store/app';
import { colors, radius } from '@/theme';
import { duration, easing } from '@/theme/motion';

/**
 * Create / edit My Development Plan. A flow of its own, completely separate from onboarding:
 * its own screen, its own components (src/components/plan-setup.tsx) and its own saved state.
 * It never reads or changes `profile.onboarded`, and never opens an onboarding screen.
 * Answers are saved as you go (state.planSetup), so closing the app resumes on the same step.
 *   /plan-setup?mode=create   start a new plan (asks before replacing an active one)
 *   /plan-setup?mode=edit     change the current plan in place (keeps its start date and goal)
 */

type StepId = 'areas' | 'goal' | 'priorities' | 'level' | 'time' | 'duration' | 'coach' | 'review';
const stepsFor = (p: PlanPrefs): StepId[] => ['areas', 'goal', ...(p.areas.length > 1 ? (['priorities'] as const) : []), 'level', 'time', 'duration', 'coach', 'review'];
const STEP_LABEL: Record<StepId, string> = { areas: 'Focus areas', goal: 'Goals', priorities: 'Priorities', level: 'Current level', time: 'Daily time', duration: 'Plan length', coach: 'Coaching', review: 'Review' };
const OPTIONAL: StepId[] = ['goal', 'priorities', 'coach'];
const MAX_AREAS = 4;
const MAX_PRIORITIES = 2;

const LEVELS: { id: PlanLevel; label: string; sub: string; icon: 'sun' | 'bolt' | 'flame' }[] = [
  { id: 'beginner', label: 'Beginner', sub: 'New to this — start gentle', icon: 'sun' },
  { id: 'intermediate', label: 'Intermediate', sub: 'Some routine already', icon: 'bolt' },
  { id: 'advanced', label: 'Advanced', sub: 'Consistent and ready to push', icon: 'flame' },
];
const TONES: { id: CoachTone; label: string; sub: string; icon: 'heart' | 'bolt' | 'sun' }[] = [
  { id: 'supportive', label: 'Encouraging', sub: 'Celebrates small wins, keeps you going', icon: 'heart' },
  { id: 'direct', label: 'Direct', sub: 'Short, honest, holds you to the standard', icon: 'bolt' },
  { id: 'calm', label: 'Calm', sub: 'Steady, no pressure, one step at a time', icon: 'sun' },
];
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const daysLabel = (d: number[]) => (d.length === 7 ? 'Every day' : d.length === 5 && [1, 2, 3, 4, 5].every((x) => d.includes(x)) ? 'Weekdays' : WEEK.filter((x) => d.includes(x)).map((x) => DAY[x]).join(' · '));

function confirm(title: string, body: string, ok: string, run: () => void) {
  if (Platform.OS === 'web') { if (window.confirm(`${title}\n\n${body}`)) run(); return; }
  Alert.alert(title, body, [{ text: 'Cancel', style: 'cancel' }, { text: ok, onPress: run }]);
}

export default function PlanSetupScreen() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const setup = useApp((s) => s.planSetup);
  const hasPlan = useApp((s) => !!s.plan);
  const wanted: PlanSetup['mode'] = params.mode === 'create' || params.mode === 'edit' ? params.mode : setup?.mode ?? (hasPlan ? 'edit' : 'create');
  const mode: PlanSetup['mode'] = wanted === 'edit' && !hasPlan ? 'create' : wanted;

  // Start (or resume) the setup. A setup already in progress for the same kind resumes where it was.
  useEffect(() => {
    const s = useApp.getState();
    if (s.planSetup && s.planSetup.mode === mode) return;
    // A new plan starts from what ASCEND already knows; editing starts from the current plan.
    s.setPlanSetup({ mode, step: 0, prefs: prefsFrom(mode === 'edit' ? s.plan : null, s.assessment, s.prefs.tone), preview: null, startedAt: Date.now() });
  }, [mode]);

  if (!setup || setup.mode !== mode) return <Screen scroll={false}><View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator color={colors.textTertiary} /></View></Screen>;
  return <Flow setup={setup} />;
}

function Flow({ setup }: { setup: PlanSetup }) {
  const s = useApp();
  const p = setup.prefs;
  const steps = stepsFor(p);
  const index = Math.min(setup.step, steps.length - 1);
  const step = steps[index];
  const save = (patch: Partial<PlanSetup>) => s.setPlanSetup({ ...setup, ...patch });
  // Changing an answer clears the generated preview, so the review always matches the answers.
  const setPrefs = (patch: Partial<PlanPrefs>) => save({ prefs: { ...p, ...patch }, preview: null });
  const go = (i: number) => { tap(); save({ step: Math.max(0, Math.min(steps.length - 1, i)) }); };
  const back = () => (index === 0 ? exit() : go(index - 1));
  const exit = () => (router.canGoBack() ? router.back() : router.replace('/journey?s=plan' as never));
  const optional = OPTIONAL.includes(step);
  const canContinue = step !== 'areas' || p.areas.length > 0;
  const questions = steps.filter((x) => x !== 'review');

  return (
    <Screen footer={step === 'review' ? undefined : (
      <Row gap={10}>
        <Button label="Back" kind="ghost" style={{ flex: 1 }} onPress={back} />
        <Button label={step === 'coach' ? 'Build my plan' : step === 'areas' && !p.areas.length ? 'Pick at least one' : 'Continue'} disabled={!canContinue} style={{ flex: 2 }} onPress={() => go(index + 1)} />
      </Row>
    )}>
      <Row between style={{ minHeight: 48 }}>
        <IconButton icon="x" label="Close. Your answers are saved." onPress={exit} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Txt v="hudS" color={colors.textTertiary}>MY DEVELOPMENT PLAN</Txt>
          <Txt v="headingS" numberOfLines={1}>{setup.mode === 'edit' ? 'Edit plan' : 'New plan'}</Txt>
        </View>
        {optional ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Skip this question" hitSlop={10} onPress={() => go(index + 1)} style={{ minWidth: 40, alignItems: 'flex-end' }}>
            <Txt v="bodyMStrong" color={colors.accentLight}>Skip</Txt>
          </Pressable>
        ) : <View style={{ width: 40 }} />}
      </Row>
      {step !== 'review' && <PlanProgress labels={questions.map((x) => `${STEP_LABEL[x]}${OPTIONAL.includes(x) ? ' · optional' : ''}`)} index={index} />}

      <Animated.View key={step} entering={FadeInDown.duration(duration.base).easing(easing.enter)} style={{ gap: 14 }}>
        {step === 'areas' && <Areas p={p} setPrefs={setPrefs} />}
        {step === 'goal' && <Goal p={p} setPrefs={setPrefs} />}
        {step === 'priorities' && <Priorities p={p} setPrefs={setPrefs} />}
        {step === 'level' && <Level p={p} setPrefs={setPrefs} />}
        {step === 'time' && <Time p={p} setPrefs={setPrefs} />}
        {step === 'duration' && <Duration p={p} setPrefs={setPrefs} />}
        {step === 'coach' && <Coach p={p} setPrefs={setPrefs} />}
        {step === 'review' && <Review setup={setup} save={save} onAdjust={() => go(0)} onBack={back} />}
      </Animated.View>
    </Screen>
  );
}

type StepProps = { p: PlanPrefs; setPrefs: (patch: Partial<PlanPrefs>) => void };

function Areas({ p, setPrefs }: StepProps) {
  const toggle = (id: string) => {
    const on = p.areas.includes(id);
    if (!on && p.areas.length >= MAX_AREAS) return;
    const areas = on ? p.areas.filter((x) => x !== id) : [...p.areas, id];
    const allowed = new Set(PLAN_AREAS.filter((a) => areas.includes(a.id)).flatMap((a) => a.goals));
    setPrefs({ areas, priorities: p.priorities.filter((x) => areas.includes(x)), goals: p.goals.filter((g) => allowed.has(g)) });
  };
  return (
    <>
      <PlanQuestion title="Choose your focus areas" sub={`Up to ${MAX_AREAS}. Fewer areas means faster progress.`} />
      <TileGrid>
        {PLAN_AREAS.map((a) => <FocusTile key={a.id} label={a.label} sub={a.sub} icon={a.icon} selected={p.areas.includes(a.id)} onPress={() => toggle(a.id)} />)}
      </TileGrid>
      <Txt v="caption" color={colors.textTertiary} center>{p.areas.length} of {MAX_AREAS} chosen{p.areas.length >= MAX_AREAS ? ' · untick one to swap it' : ''}</Txt>
    </>
  );
}

function Goal({ p, setPrefs }: StepProps) {
  const options = goalOptions(p.areas);
  const toggle = (id: string) => setPrefs({ goals: p.goals.includes(id) ? p.goals.filter((x) => x !== id) : [...p.goals, id] });
  return (
    <>
      <PlanQuestion title="What do you want to achieve?" sub="Pick what fits. Your own goal goes to Journey → Goals with a deadline." />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {options.map((g) => <GoalChip key={g.id} label={g.name} icon={g.icon} selected={p.goals.includes(g.id)} onPress={() => toggle(g.id)} />)}
      </View>
      <Input label="Your own goal (optional)" value={p.customGoal} placeholder="e.g. Run 5 km without stopping" onChangeText={(t) => setPrefs({ customGoal: t.slice(0, 120) })} />
    </>
  );
}

function Priorities({ p, setPrefs }: StepProps) {
  const toggle = (id: string) => {
    if (p.priorities.includes(id)) setPrefs({ priorities: p.priorities.filter((x) => x !== id) });
    else setPrefs({ priorities: [...p.priorities, id].slice(-MAX_PRIORITIES) });
  };
  return (
    <>
      <PlanQuestion title="What matters most right now?" sub={`Tap up to ${MAX_PRIORITIES}, most important first. They lead your plan.`} />
      <View style={{ gap: 8 }}>
        {p.areas.map((id) => {
          const a = areaById(id)!;
          const rank = p.priorities.indexOf(id);
          const on = rank >= 0;
          return (
            <PlanOption key={id} label={a.label} sub={on ? `Priority ${rank + 1}` : a.sub} icon={a.icon} selected={on} onPress={() => toggle(id)}
              right={<View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.accent : 'transparent', borderWidth: on ? 0 : 2, borderColor: colors.borderStrong }}>{on && <Txt v="bodyMStrong" color={colors.textOnAccent}>{rank + 1}</Txt>}</View>} />
          );
        })}
      </View>
    </>
  );
}

function Level({ p, setPrefs }: StepProps) {
  return (
    <>
      <PlanQuestion title="Where are you starting from?" sub="Your plan starts at the right difficulty and grows with you." />
      <View style={{ gap: 8 }}>
        {LEVELS.map((l) => <PlanOption key={l.id} label={l.label} sub={l.sub} icon={l.icon} selected={p.level === l.id} onPress={() => setPrefs({ level: l.id })} />)}
      </View>
    </>
  );
}

/** A step slider: tap a stop, or use − / +. Works the same on every platform. */
function MinuteSlider({ value, onChange }: { value: number; onChange: (m: number) => void }) {
  const i = Math.max(0, MINUTE_STOPS.findIndex((m) => m >= value));
  const set = (k: number) => { tap(); onChange(MINUTE_STOPS[Math.max(0, Math.min(MINUTE_STOPS.length - 1, k))]); };
  return (
    <View style={{ gap: 14 }} accessibilityRole="adjustable" accessibilityLabel="Minutes a day" accessibilityValue={{ text: `${value} minutes` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => set(i + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}>
      <Row between>
        <IconButton icon="chevL" label="Less time" onPress={() => set(i - 1)} />
        <View style={{ alignItems: 'center' }}>
          <Txt v="displayL">{value >= 120 ? '2 h' : value}</Txt>
          <Txt v="bodyS" color={colors.textTertiary}>{value >= 120 ? 'a day' : 'minutes a day'}</Txt>
        </View>
        <IconButton icon="chevR" label="More time" onPress={() => set(i + 1)} />
      </Row>
      <View style={{ flexDirection: 'row', alignItems: 'center', height: 36 }}>
        {MINUTE_STOPS.map((m, k) => (
          <Pressable key={m} accessibilityLabel={`${m} minutes`} onPress={() => set(k)} hitSlop={6} style={{ flex: 1, height: 36, justifyContent: 'center' }}>
            <View style={{ height: 6, marginHorizontal: 1, borderRadius: 3, backgroundColor: k <= i ? colors.accent : colors.bgRaised }} />
            {k === i && <View style={{ position: 'absolute', alignSelf: 'center', width: 22, height: 22, borderRadius: 11, backgroundColor: colors.textPrimary, borderWidth: 3, borderColor: colors.accent }} />}
          </Pressable>
        ))}
      </View>
      <Row between><Txt v="caption" color={colors.textTertiary}>10 min</Txt><Txt v="caption" color={colors.textTertiary}>2 hours</Txt></Row>
    </View>
  );
}

function Time({ p, setPrefs }: StepProps) {
  const n = actionCap(p.minutes, p.level);
  return (
    <>
      <PlanQuestion title="How much time do you really have?" sub="On a normal day, not your best one. A plan you keep beats a big one you drop." />
      <Card><MinuteSlider value={p.minutes} onChange={(minutes) => setPrefs({ minutes })} /></Card>
      <Txt v="bodyS" color={colors.textSecondary} center>That’s about {n} daily action{n === 1 ? '' : 's'} to start.</Txt>
    </>
  );
}

function Duration({ p, setPrefs }: StepProps) {
  return (
    <>
      <PlanQuestion title="How long should this plan run?" sub="At the end you review it and choose what’s next." />
      <TileGrid>
        {PLAN_DURATIONS.map((d) => <NumberTile key={d.weeks} value={String(d.weeks)} unit="weeks" sub={d.sub} selected={p.weeks === d.weeks} onPress={() => setPrefs({ weeks: d.weeks })} />)}
      </TileGrid>
    </>
  );
}

function Coach({ p, setPrefs }: StepProps) {
  return (
    <>
      <PlanQuestion title="How should your coach guide you?" sub="Changes how ASCEND talks to you about your plan." />
      <View style={{ gap: 8 }}>
        {TONES.map((t) => <PlanOption key={t.id} label={t.label} sub={t.sub} icon={t.icon} selected={p.coach === t.id} onPress={() => setPrefs({ coach: t.id })} />)}
      </View>
      <Input label="Anything your coach should know? (optional)" value={p.notes} multiline placeholder="e.g. Bad knee, night shifts on weekends" onChangeText={(t) => setPrefs({ notes: t.slice(0, 200) })} />
    </>
  );
}

// ---- Review ------------------------------------------------------------------------------------

function Review({ setup, save, onAdjust, onBack }: { setup: PlanSetup; save: (patch: Partial<PlanSetup>) => void; onAdjust: () => void; onBack: () => void }) {
  const s = useApp();
  // Build the plan when the review opens (and after any answer changed). A short pause so the
  // moment of "building" reads as a step of its own.
  useEffect(() => {
    if (setup.preview) return;
    const t = setTimeout(() => {
      const st = useApp.getState();
      const cur = st.planSetup;
      if (cur) st.setPlanSetup({ ...cur, preview: buildDevelopmentPlan(cur.prefs, st.assessment, cur.preview?.variant ?? 0) });
    }, 900);
    return () => clearTimeout(t);
  }, [setup.preview]);

  const plan = setup.preview;
  const actions = useMemo(() => planActions(plan), [plan]);
  if (!plan) {
    return (
      <View style={{ alignItems: 'center', gap: 16, paddingVertical: 60 }}>
        <ActivityIndicator color={colors.accentLight} size="large" />
        <Txt v="headingM" center>Building your plan</Txt>
        <Txt v="bodyS" color={colors.textSecondary} center>Matching actions to your goals, level and {setup.prefs.minutes} minutes a day…</Txt>
      </View>
    );
  }

  const p = setup.prefs;
  const minutes = planMinutes(plan);
  const accepted = plan.sections.filter((x) => x.status === 'accepted');
  // Weekly goals come from the actions actually in the plan, so nothing trimmed out is listed.
  const weekly = accepted.map((x) => { const n = x.actions.reduce((t, a) => t + a.days.length, 0); return `${x.title}: ${n} session${n === 1 ? '' : 's'}`; });
  const boss = plan.challengeId ? bossById(plan.challengeId) : undefined;
  const bossRunning = !!(boss && s.bosses[boss.id] && !s.bosses[boss.id].wonAt);
  const replacing = setup.mode === 'create' && !!s.plan;
  const regenerate = () => { tap(); save({ preview: buildDevelopmentPlan(p, s.assessment, (plan.variant ?? 0) + 1) }); };

  const activate = () => {
    const run = () => {
      s.activatePlan(plan, setup.mode === 'edit' ? 'edit' : 'new', assessmentFor(p, s.assessment));
      success();
      router.replace('/your-plan' as never);
    };
    if (replacing) confirm('Replace your current plan?', 'Your habits, completed missions, XP, streaks and achievements all stay. Missions that aren’t in the new plan are archived with their history.', 'Start new plan', run);
    else run();
  };

  return (
    <>
      <View style={{ gap: 6 }}>
        <Txt v="hudS" color={colors.accentLight}>YOUR DEVELOPMENT PLAN</Txt>
        <Txt v="displayM">{p.customGoal.trim() ? `Towards: ${p.customGoal.trim()}` : 'Here’s your plan'}</Txt>
        <Txt v="bodyS" color={colors.textSecondary}>{plan.profileLine}</Txt>
      </View>

      <Card style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        {[[String(actions.length), 'DAILY ACTIONS'], [String(minutes), 'MIN / DAY'], [String(p.weeks), 'WEEKS']].map(([v, k]) => (
          <View key={k} style={{ alignItems: 'center', flex: 1 }}><Txt v="hudL">{v}</Txt><Txt v="caption" color={colors.textTertiary}>{k}</Txt></View>
        ))}
      </Card>
      {plan.strengths.map((x) => <Txt key={x} v="bodyS" color={colors.textSecondary}>{x}</Txt>)}

      {/* Daily habits: become habits in the Habit Tracker and missions on Home */}
      <Card style={{ gap: 12 }}>
        <Row between><Txt v="headingS">Daily habits & missions</Txt><Txt v="caption" color={colors.textTertiary}>Go to Habits & Home</Txt></Row>
        {actions.length === 0 && <Txt v="bodyS" color={colors.textSecondary}>Switch on at least one area below.</Txt>}
        {actions.map((a) => (
          <Row key={a.id}>
            <IconTile icon={a.icon} color={colors.accentLight} size={34} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt v="bodyMStrong" numberOfLines={1}>{a.title}</Txt>
              <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{daysLabel(a.days)} · {a.time} · {a.minutes} min</Txt>
            </View>
            <Txt v="hudS" color={colors.accentLight}>+{a.xp}</Txt>
          </Row>
        ))}
      </Card>

      {/* Schedule: what each day looks like */}
      <Card style={{ gap: 10 }}>
        <Txt v="headingS">Your week</Txt>
        <Row gap={6}>
          {WEEK.map((d) => {
            const today = actions.filter((a) => a.days.includes(d));
            const m = today.reduce((t, a) => t + a.minutes, 0);
            return (
              <View key={d} accessibilityLabel={`${DAY[d]}: ${today.length} actions, ${m} minutes`} style={{ flex: 1, minWidth: 0, alignItems: 'center', gap: 4, paddingVertical: 8, borderRadius: radius.lg, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
                <Label v="caption" center color={colors.textTertiary} style={{ alignSelf: 'stretch' }}>{DAY[d]}</Label>
                <Txt v="hudM">{today.length}</Txt>
                <Label v="caption" center color={colors.textTertiary} style={{ alignSelf: 'stretch' }}>{m}m</Label>
              </View>
            );
          })}
        </Row>
      </Card>

      {weekly.length > 0 && (
        <Card style={{ gap: 6 }}>
          <Txt v="headingS">Weekly goals</Txt>
          <Txt v="bodyS" color={colors.textSecondary}>• {plan.weeklyTarget} missions a week keeps you on track</Txt>
          {weekly.map((w) => <Txt key={w} v="bodyS" color={colors.textSecondary}>• {w}</Txt>)}
        </Card>
      )}

      {(plan.timeline ?? []).length > 0 && (
        <Card style={{ gap: 10 }}>
          <Txt v="headingS">Milestones</Txt>
          {plan.timeline!.map((m) => (
            <Row key={`${m.week}-${m.title}`} gap={10}>
              <View style={{ minWidth: 58, paddingHorizontal: 8, height: 26, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgElevated }}><Txt v="caption" color={colors.textSecondary}>Week {m.week}</Txt></View>
              <Txt v="bodyS" style={{ flex: 1 }}>{m.title}</Txt>
            </Row>
          ))}
          {plan.goal && <Txt v="caption" color={colors.textTertiary}>Added to Journey → Goals as “{plan.goal.title}”, due {prettyDate(addDays(dateKey(), plan.goal.days))}.</Txt>}
        </Card>
      )}

      {boss && (
        <Card style={{ gap: 8 }}>
          <Row between><Txt v="caption" color={colors.textTertiary}>Suggested challenge</Txt><Txt v="caption" color={colors.textTertiary}>+{boss.rewardXp} XP</Txt></Row>
          <Txt v="headingS">{boss.name}</Txt>
          <Txt v="bodyS" color={colors.textSecondary}>{boss.objective}</Txt>
          {bossRunning ? <Txt v="bodyS" color={colors.success}>You’re already doing this challenge.</Txt>
            : <Toggle label="Start it with my plan" value={!!plan.joinChallenge} onChange={(v) => save({ preview: { ...plan, joinChallenge: v } })} />}
        </Card>
      )}

      {/* Areas: switch whole sections on or off */}
      <View style={{ gap: 8 }}>
        <Txt v="headingS">Areas in this plan</Txt>
        {plan.sections.map((sec) => {
          const on = sec.status === 'accepted';
          return (
            <Card key={sec.id} style={{ gap: 8, opacity: on ? 1 : 0.7 }}>
              <Row between>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Txt v="bodyMStrong">{sec.title}</Txt>
                  <Txt v="bodyS" color={colors.textTertiary} numberOfLines={2}>{sec.objective}</Txt>
                </View>
                <Chip label={on ? 'Included' : 'Left out'} selected={on} onPress={() => save({ preview: toggleSection(plan, sec.id) })} />
              </Row>
              {sec.note && <Txt v="caption" color={colors.textSecondary}>{sec.note}</Txt>}
            </Card>
          );
        })}
      </View>

      <Row gap={10}>
        <Button label="Regenerate" kind="secondary" icon="refresh" style={{ flex: 1 }} onPress={regenerate} />
        <Button label="Adjust answers" kind="ghost" icon="edit" style={{ flex: 1 }} onPress={onAdjust} />
      </Row>
      {replacing && <Txt v="caption" color={colors.textTertiary} center>This replaces your current plan. Your habits, XP, streaks and achievements stay.</Txt>}
      <Button label={setup.mode === 'edit' ? 'Save my plan' : 'Activate my plan'} disabled={!actions.length} onPress={activate} />
      <Button label="Back" kind="ghost" onPress={onBack} />
      <Txt v="caption" color={colors.textTertiary} center>Built on your phone by ASCEND’s plan engine. You can edit, pause or regenerate it any time.</Txt>
    </>
  );
}
