import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Ascent } from '@/components/ascent';
import { BreakEntry } from '@/components/break';
import { GroupTitle, groupHabits, HabitRow } from '@/components/habit-row';
import { Icon, type IconName } from '@/components/icon';
import { QuitHomeCard } from '@/components/quit';
import { ProgressBar } from '@/components/rpg';
import { Button, Card, Chip, Empty, IconTile, Label, Row, Screen, success, tap, Txt } from '@/components/ui';
import { AREAS, PATHS } from '@/data/content';
import { challengeOfWeek } from '@/data/habits';
import { pathStats } from '@/data/paths';
import { NEXT_LEVEL, suggestions, todaysMissions } from '@/lib/adapt';
import { addDays, dateKey, dayShort, daysBetween, fromKey, prettyDate } from '@/lib/dates';
import { isFlexible, scheduleLabel, statusOn } from '@/lib/habits';
import { planDoneThisWeek, planState, planTitle, planWeek } from '@/lib/plan-setup';
import { isDone, useApp } from '@/store/app';
import { colors, pathColors, pillarColors, radius, tint } from '@/theme';

const SECTIONS = [
  { id: 'path', label: 'Path', icon: 'crown' },
  { id: 'habits', label: 'Habits', icon: 'flame' },
  { id: 'goals', label: 'Goals', icon: 'target' },
  { id: 'plan', label: 'Plan', icon: 'calendar' },
] as const satisfies readonly { id: string; label: string; icon: IconName }[];
type Section = (typeof SECTIONS)[number]['id'];
const isSection = (x: unknown): x is Section => SECTIONS.some((s) => s.id === x);

/**
 * Journey: everything you're working on, in three plain sections.
 *   Habits — the habit tracker: every habit, any of the last 7 days, add / edit / pause / archive.
 *   Goals  — what you're aiming for and how far along each one is.
 *   Plan   — your personal plan, bonus missions, skills and tools.
 * `?s=goals` (etc.) opens a section directly. The old `/habits` link lands on Habits.
 */
export default function Journey() {
  const params = useLocalSearchParams<{ s?: string }>();
  const section: Section = isSection(params.s) ? params.s : 'path';
  const go = (s: Section) => { tap(); router.setParams({ s } as never); };
  const add = section === 'goals' ? { label: 'New goal', href: '/goal/new' } : { label: 'New habit', href: '/habit/new' };

  return (
    <Screen tabs>
      <Row between gap={8}>
        <Txt v="displayM" numberOfLines={1} style={{ flexShrink: 1 }}>Journey</Txt>
        {(section === 'habits' || section === 'goals') && (
          <Pressable accessibilityRole="button" accessibilityLabel={add.label} onPress={() => { tap(); router.push(add.href as never); }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.accent }}>
            <Icon name="plus" size={16} color={colors.textOnAccent} strokeWidth={2.6} />
            <Txt v="bodyMStrong" color={colors.textOnAccent}>{add.label}</Txt>
          </Pressable>
        )}
      </Row>

      <View accessibilityRole="tablist" style={{ flexDirection: 'row', padding: 4, borderRadius: radius.pill, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
        {SECTIONS.map((x) => {
          const on = x.id === section;
          return (
            <Pressable key={x.id} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={x.label} onPress={() => go(x.id)}
              style={{ flex: 1, minWidth: 0, minHeight: 42, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: on ? colors.accent : 'transparent' }}>
              <Icon name={x.icon} size={15} color={on ? colors.textOnAccent : colors.textSecondary} />
              <Label v="bodyMStrong" color={on ? colors.textOnAccent : colors.textSecondary}>{x.label}</Label>
            </Pressable>
          );
        })}
      </View>

      {section === 'path' && <Ascent />}
      {section === 'habits' && <Habits />}
      {section === 'goals' && <Goals />}
      {section === 'plan' && <Plan />}
    </Screen>
  );
}

// ---- Habits: the tracker ------------------------------------------------------------------------

function Habits() {
  const s = useApp();
  const today = dateKey();
  const [day, setDay] = useState(today);
  const [showArchived, setShowArchived] = useState(false);
  const isToday = day === today;
  const isYesterday = day === addDays(today, -1);
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const g = groupHabits(s, day);
  const planned = g.open.length + g.missed.length + g.done.filter((h) => !isFlexible(h)).length;
  const doneFixed = g.done.filter((h) => !isFlexible(h)).length;

  if (s.habits.length === 0) {
    return (
      <>
        <Empty icon="flame" title="No habits yet" body="A habit is something you repeat: daily, on certain days, or a few times a week. Start with one small one." action="Add my first habit" onAction={() => router.push('/habit/new')} />
        <BreakArea />
      </>
    );
  }

  return (
    <>
      {/* Last 7 days: tap a day to see (or late-log yesterday). Today is on the right. */}
      <Row gap={6}>
        {week.map((d) => {
          const on = d === day;
          const live = s.habits.filter((h) => !h.archivedAt && !isFlexible(h));
          const p = live.filter((h) => ['done', 'pending', 'missed', 'frozen'].includes(statusOn(h, s, d)));
          const dn = p.filter((h) => isDone(s, h.id, d)).length;
          const pct = p.length ? dn / p.length : 0;
          return (
            <Pressable key={d} onPress={() => { tap(); setDay(d); }} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${prettyDate(d)}, ${dn} of ${p.length} done`}
              style={{ flex: 1, minWidth: 0, minHeight: 64, paddingVertical: 8, borderRadius: radius.lg, alignItems: 'center', gap: 4, backgroundColor: on ? colors.accent : colors.glassCard, borderWidth: 1, borderColor: on ? colors.accent : colors.glassBorder }}>
              <Label v="caption" center color={on ? colors.textOnAccent : colors.textTertiary} style={{ alignSelf: 'stretch' }}>{d === today ? 'Today' : dayShort(d)}</Label>
              <Txt v="hudM" color={on ? colors.textOnAccent : colors.textPrimary}>{fromKey(d).getDate()}</Txt>
              <View style={{ height: 10, justifyContent: 'center' }}>
                {p.length > 0 && pct >= 1
                  ? <Icon name="check" size={11} color={on ? colors.textOnAccent : colors.success} strokeWidth={3} />
                  : <View style={{ width: 18, height: 3, borderRadius: 2, backgroundColor: on ? tint('#000000', 0.15) : colors.bgRaised, overflow: 'hidden' }}><View style={{ width: `${pct * 100}%`, height: 3, backgroundColor: on ? colors.textOnAccent : colors.accentLight }} /></View>}
              </View>
            </Pressable>
          );
        })}
      </Row>

      <Row between>
        <Txt v="headingS">{isToday ? 'Today' : prettyDate(day)} · {planned ? `${doneFixed} of ${planned} done` : 'nothing scheduled'}</Txt>
        {!isToday && <Pressable hitSlop={8} onPress={() => { tap(); setDay(today); }}><Txt v="bodyS" color={colors.accentLight}>Back to today</Txt></Pressable>}
      </Row>
      {!isToday && <Txt v="caption" color={colors.textTertiary}>{isYesterday ? 'Forgot one yesterday? You can still log it (half XP).' : 'Earlier days are locked so your history stays real.'}</Txt>}

      {g.open.length > 0 && <GroupTitle title={isToday ? 'To do' : 'Open'} count={g.open.length} />}
      {g.open.map((h) => <HabitRow key={h.id} habit={h} date={day} />)}
      {g.missed.length > 0 && <GroupTitle title={isYesterday ? 'Not logged' : 'Missed'} count={g.missed.length} />}
      {g.missed.map((h) => <HabitRow key={h.id} habit={h} date={day} />)}
      {g.weekly.length > 0 && <GroupTitle title="Any day this week" count={g.weekly.length} />}
      {g.weekly.map((h) => <HabitRow key={h.id} habit={h} date={day} />)}
      {g.done.length > 0 && <GroupTitle title="Done" count={g.done.length} hint={isToday ? 'Tap ✓ again to undo' : undefined} />}
      {g.done.map((h) => <HabitRow key={h.id} habit={h} date={day} subtle />)}
      {g.rest.length > 0 && (
        <>
          <GroupTitle title={isToday ? 'Not today' : 'Rest day'} count={g.rest.length} hint="Not scheduled · never missed" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {g.rest.map((h) => (
              <Pressable key={h.id} accessibilityRole="button" accessibilityLabel={`${h.title}, ${scheduleLabel(h)}. Open history.`} onPress={() => router.push(`/habit/${h.id}`)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
                <Icon name={h.icon} size={14} color={colors.textTertiary} /><Txt v="bodyS" color={colors.textSecondary}>{h.title}</Txt>
              </Pressable>
            ))}
          </View>
        </>
      )}

      <Txt v="caption" color={colors.textTertiary} center>Tap ✓ to complete · tap again to undo · tap a habit for its streak and calendar</Txt>

      {/* Paused and archived: still here, never lost */}
      {(g.paused.length > 0 || g.archived.length > 0 || s.routines.length > 0) && (
        <View style={{ borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder, overflow: 'hidden' }}>
          {g.paused.map((h, i) => (
            <ManageRow key={h.id} first={i === 0} icon="pause" title={h.title} sub="Paused · no days count as missed" onPress={() => router.push(`/habit/${h.id}`)} />
          ))}
          {g.archived.length > 0 && (
            <ManageRow first={g.paused.length === 0} icon="archive" title={`Archived habits · ${g.archived.length}`} sub={showArchived ? 'Tap one to restore it' : 'History kept'} chevron={showArchived ? 'chevD' : 'chevR'} onPress={() => setShowArchived(!showArchived)} />
          )}
          {showArchived && g.archived.map((h) => (
            <ManageRow key={h.id} icon={h.icon} title={h.title} sub={`Archived ${prettyDate(h.archivedAt!)}`} onPress={() => router.push(`/habit/${h.id}`)} />
          ))}
          {s.routines.map((r, i) => (
            <ManageRow key={r.id} first={i === 0 && g.paused.length === 0 && g.archived.length === 0} icon="clock" title={r.name} sub={`Routine · ${r.time} · ${r.habitIds.length} habits`} onPress={() => router.push(`/routine/${r.id}`)} />
          ))}
        </View>
      )}

      <BreakArea />
    </>
  );
}

function ManageRow({ icon, title, sub, onPress, first, chevron = 'chevR' }: { icon: IconName; title: string; sub: string; onPress: () => void; first?: boolean; chevron?: IconName }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 14, borderTopWidth: first ? 0 : 1, borderColor: colors.borderSubtle, backgroundColor: pressed ? colors.bgElevated : 'transparent' })}>
      <Icon name={icon} size={17} color={colors.textSecondary} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt v="bodyMStrong" numberOfLines={1}>{title}</Txt>
        <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{sub}</Txt>
      </View>
      <Icon name={chevron} size={14} color={colors.textTertiary} />
    </Pressable>
  );
}

/** Habits you want to stop or cut down: private, kept apart from the ones you're building. */
function BreakArea() {
  const hasQuit = useApp((s) => s.quit.timers.some((t) => !t.archivedAt));
  return (
    <View style={{ gap: 8, marginTop: 6 }}>
      <GroupTitle title="Habits to break" hint="Private" />
      {hasQuit && <QuitHomeCard />}
      <BreakEntry />
    </View>
  );
}

// ---- Goals ----------------------------------------------------------------------------------------

function Goals() {
  const goals = useApp((s) => s.goals);
  const [done, setDone] = useState(false);
  const list = goals.filter((g) => (done ? !!g.completedAt : !g.completedAt));
  const today = dateKey();
  return (
    <>
      <Txt v="bodyM" color={colors.textSecondary}>A goal is something you want to reach by a date. Break it into steps and tick them off.</Txt>
      <Row gap={8}>
        <Chip label={`Active · ${goals.filter((g) => !g.completedAt).length}`} selected={!done} onPress={() => setDone(false)} />
        <Chip label={`Reached · ${goals.filter((g) => g.completedAt).length}`} selected={done} onPress={() => setDone(true)} />
      </Row>
      {list.length === 0 ? (
        <Empty icon="target" title={done ? 'No goals reached yet' : 'Set your first goal'} body="Pick something that matters in the next 30–90 days." action={done ? undefined : 'Create a goal'} onAction={done ? undefined : () => router.push('/goal/new')} />
      ) : list.map((g) => {
        const d = g.milestones.filter((m) => m.done).length;
        const pct = d / Math.max(1, g.milestones.length);
        const left = daysBetween(today, g.deadline);
        const area = AREAS.find((a) => a.pillar === g.pillar);
        return (
          <Card key={g.id} onPress={() => router.push(`/goal/${g.id}`)} style={{ gap: 10 }}>
            <Row>
              <IconTile icon={area?.icon ?? 'target'} color={pillarColors[g.pillar]} size={36} />
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Txt v="headingS" numberOfLines={2}>{g.title}</Txt>
                <Txt v="bodyS" color={colors.textTertiary} numberOfLines={1}>{g.completedAt ? 'Reached' : left >= 0 ? `${left} days left · ${prettyDate(g.deadline)}` : 'Past the deadline — adjust it?'}</Txt>
              </View>
              <Txt v="hudM">{Math.round(pct * 100)}%</Txt>
            </Row>
            <ProgressBar progress={pct} height={6} color={pillarColors[g.pillar]} />
            <Txt v="caption" color={colors.textSecondary}>{d} of {g.milestones.length} steps done</Txt>
          </Card>
        );
      })}
    </>
  );
}

// ---- Plan -----------------------------------------------------------------------------------------

function PlanCard({ missions, chosen }: { missions: number; chosen: string[] }) {
  const s = useApp();
  const st = planState(s);
  const today = dateKey();
  const setup = (mode: 'create' | 'edit') => router.push({ pathname: '/plan-setup', params: { mode } } as never);
  const discard = () => { tap(); s.setPlanSetup(null); };

  if (!s.plan) {
    return (
      <Card style={{ gap: 10 }}>
        <Row gap={10}><IconTile icon="target" color={colors.accentLight} size={36} /><Txt v="headingS" style={{ flex: 1 }}>My development plan</Txt></Row>
        <Txt v="bodyS" color={colors.textSecondary}>Choose what to improve, how much time you have and how long to go for. ASCEND builds a realistic plan with habits, missions and milestones.</Txt>
        <Button label={st.setupInProgress ? 'Continue my plan setup' : 'Create a plan'} icon="plus" onPress={() => setup('create')} />
        {st.setupInProgress && <Button label="Start over" kind="ghost" onPress={discard} />}
      </Card>
    );
  }
  const w = planWeek(s.plan, today);
  const done = planDoneThisWeek(s, today);
  const target = s.plan.weeklyTarget ?? 0;
  const paused = s.plan.status === 'paused';
  return (
    <Card onPress={() => router.push('/your-plan' as never)} style={{ gap: 10 }}>
      <Row between>
        <Txt v="headingS" style={{ flex: 1 }} numberOfLines={1}>My plan · {planTitle(s.plan)}</Txt>
        <Icon name="chevR" size={16} color={colors.textTertiary} />
      </Row>
      <Txt v="bodyS" color={colors.textSecondary}>
        {paused ? 'Paused. Missions don’t count as missed until you resume.' : `${missions} mission${missions === 1 ? '' : 's'}${chosen.length && !s.plan.prefs ? ` · ${chosen.join(', ')}` : ''}${w ? ` · week ${w.week} of ${w.of}` : ''}. Missions show up in your habits and on Home.`}
      </Txt>
      {!paused && target > 0 && <Row gap={10}><ProgressBar progress={Math.min(1, done / target)} height={6} style={{ flex: 1 }} /><Txt v="caption" color={colors.textSecondary}>{done}/{target} this week</Txt></Row>}
      <Row gap={10}>
        <Button label="Edit plan" kind="secondary" icon="edit" style={{ flex: 1 }} onPress={() => setup('edit')} />
        {paused ? <Button label="Resume" kind="secondary" icon="play" style={{ flex: 1 }} onPress={() => s.resumePlan()} />
          : <Button label="View plan" kind="ghost" style={{ flex: 1 }} onPress={() => router.push('/your-plan' as never)} />}
      </Row>
      {st.setupInProgress && s.planSetup?.mode === 'create' && <Button label="Continue my new plan setup" kind="ghost" onPress={() => setup('create')} />}
    </Card>
  );
}

function Plan() {
  const s = useApp();
  const today = dateKey();
  const plan = todaysMissions(s);
  const missions = s.habits.filter((h) => h.mission && !h.archivedAt);
  const tip = suggestions(s)[0];
  const tipHabit = tip ? s.habits.find((x) => x.id === tip.habitId) : undefined;
  const { week, challenge } = challengeOfWeek(today);
  const cp = challenge.progress(s, week);
  const claimed = s.xp.some((e) => e.ref === `hchallenge:${week}`);
  const spiritual = s.profile.areas.includes('spiritual') || !!s.profile.faith;
  const paths = pathStats(s).filter((p) => !p.private || spiritual).sort((a, b) => b.xp - a.xp).slice(0, 5);
  const chosen = PATHS.filter((p) => s.profile.paths.includes(p.id)).map((p) => p.name);

  return (
    <>
      {/* My Development Plan: its own setup flow (/plan-setup), never onboarding */}
      <PlanCard missions={missions.length} chosen={chosen} />

      {plan.more.length > 0 && (
        <Card onPress={() => router.push('/quests')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Icon name="plus" size={18} color={colors.accentLight} />
          <Txt v="bodyM" style={{ flex: 1 }}>{plan.more.length} bonus mission{plan.more.length > 1 ? 's' : ''} today if you have time</Txt>
          <Icon name="chevR" size={16} color={colors.textTertiary} />
        </Card>
      )}

      {/* One suggestion to make the plan fit you better */}
      {tip && tipHabit && (
        <Card style={{ gap: 10 }}>
          <Txt v="caption" color={colors.textTertiary}>Suggestion</Txt>
          <Txt v="bodyM">{tip.body}</Txt>
          <Row gap={10} style={{ justifyContent: 'flex-end' }}>
            <Button label="Not now" kind="ghost" style={{ height: 40, paddingHorizontal: 14 }} onPress={() => s.dismissAdapt(tip.key)} />
            <Button label={tip.kind === 'level-up' ? 'Make it harder' : 'Make it easier'} style={{ height: 40, paddingHorizontal: 16 }}
              onPress={() => { s.updateHabit(tipHabit.id, tip.kind === 'level-up' ? { level: NEXT_LEVEL[tipHabit.level ?? 'beginner'], useShort: false, minutes: Math.round((tipHabit.minutes ?? 10) * 1.25) } : { useShort: true }); s.dismissAdapt(tip.key); }} />
          </Row>
        </Card>
      )}

      {/* This week's habit challenge */}
      <Card style={{ gap: 8 }}>
        <Row between><Txt v="caption" color={colors.textTertiary}>This week’s challenge</Txt><Txt v="caption" color={colors.textTertiary}>+{challenge.xp} XP</Txt></Row>
        <Txt v="headingS">{challenge.title}</Txt>
        <Txt v="bodyS" color={colors.textSecondary}>{challenge.detail}</Txt>
        <Row gap={10}><ProgressBar progress={cp.have / cp.need} height={6} style={{ flex: 1 }} /><Txt v="caption" color={colors.textSecondary}>{cp.have}/{cp.need}</Txt></Row>
        {cp.have >= cp.need && !claimed && <Button label={`Claim +${challenge.xp} XP`} onPress={() => { if (s.claimReward(`hchallenge:${week}`, challenge.xp, `Weekly challenge: ${challenge.title}`, 'quest')) success(); }} />}
        {claimed && <Txt v="bodyS" color={colors.success}>Completed. A new challenge arrives on Monday.</Txt>}
      </Card>

      {/* Skills grow from the XP of matching habits */}
      {paths.length > 0 && (
        <Card onPress={() => router.push('/tree' as never)} style={{ gap: 12 }}>
          <Row between><Txt v="headingS">Skills</Txt><Row gap={2}><Txt v="bodyS" color={colors.textSecondary}>All skills</Txt><Icon name="chevR" size={13} color={colors.textTertiary} /></Row></Row>
          {paths.map((p) => (
            <View key={p.id} style={{ gap: 5 }}>
              <Row between><Txt v="bodyM">{p.name}</Txt><Txt v="caption" color={colors.textTertiary}>Level {p.level}</Txt></Row>
              <ProgressBar progress={p.xp > 0 ? p.progress : 0} height={4} color={pathColors[p.id]} />
            </View>
          ))}
        </Card>
      )}

      {/* Tools */}
      <View style={{ gap: 8 }}>
        <Txt v="headingM">Tools</Txt>
        <View style={{ borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder, overflow: 'hidden' }}>
          {([
            ['pen', 'My transformation', 'Promise, proof, photos, letters', '/transformation'],
            ['dumbbell', 'Training', 'Workouts and programs', '/training'],
            ['book', 'Reading', 'Books and pages', '/reading'],
            ['calendar', 'Planner', 'Plan your week and to-dos', '/planner'],
            ['swords', 'Boss challenges', 'Multi-week challenges against yourself', '/bosses'],
            ['smile', 'Glow-up', 'Grooming and style routines', '/glowup'],
          ] as [IconName, string, string, string][]).map(([icon, title, sub, href], i) => (
            <ManageRow key={href} first={i === 0} icon={icon} title={title} sub={sub} onPress={() => router.push(href as never)} />
          ))}
        </View>
      </View>
    </>
  );
}
