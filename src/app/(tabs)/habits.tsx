import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { BuildBreakSwitch } from '@/components/break';
import { HabitCard, habitColor } from '@/components/habits';
import { Icon } from '@/components/icon';
import { ProgressSection } from '@/components/progress-section';
import { ProgressBar, Ring } from '@/components/rpg';
import { Button, Card, Chip, IconTile, Label, Row, Screen, SectionHeader, success, tap, Txt } from '@/components/ui';
import { challengeOfWeek, SUGGESTED_HABITS } from '@/data/habits';
import { addDays, dateKey, dayShort, fromKey, prettyDate } from '@/lib/dates';
import { ALL_DONE_XP, bestStreakOf, doneInWeek, isArchived, isFlexible, isPausedNow, needsFreshStart, scheduleLabel, statusOn, target } from '@/lib/habits';
import { isDone, useApp, type Habit } from '@/store/app';
import { colors, radius, tint } from '@/theme';

/**
 * Habits: today's habits as cards with a one-tap check and their history right underneath.
 * Pending first, then flexible weekly habits, then what's done. Rest days are shown as rest,
 * never as missed.
 */
export default function Habits() {
  const s = useApp();
  const today = dateKey();
  const [day, setDay] = useState(today);
  const [view, setView] = useState<'day' | 'all'>('day');
  const isToday = day === today;
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));

  const live = s.habits.filter((h) => !isArchived(h));
  const groups = useMemo(() => {
    const byTime = (a: Habit, b: Habit) => (a.order ?? 99) - (b.order ?? 99) || a.time.localeCompare(b.time);
    const fixed = live.filter((h) => !isFlexible(h)).sort(byTime);
    const st = (h: Habit) => statusOn(h, s, day, today);
    return {
      todo: fixed.filter((h) => st(h) === 'pending'),
      missed: fixed.filter((h) => st(h) === 'missed' || st(h) === 'frozen'),
      done: live.filter((h) => isDone(s, h.id, day)).sort(byTime),
      flexible: live.filter((h) => isFlexible(h) && !isDone(s, h.id, day) && !isPausedNow(h)).sort(byTime),
      rest: fixed.filter((h) => st(h) === 'rest' || st(h) === 'skipped'),
      paused: live.filter((h) => isPausedNow(h)),
    };
  }, [live, s, day, today]);

  const planned = groups.todo.length + groups.missed.length + groups.done.filter((h) => !isFlexible(h)).length;
  const doneFixed = groups.done.filter((h) => !isFlexible(h)).length;
  const allDone = planned > 0 && doneFixed === planned;
  const habitXpToday = s.xp.filter((e) => e.date === today && (e.source === 'habit' || e.source === 'streak' || e.source === 'habit-day')).reduce((a, e) => a + e.amount, 0);
  const fresh = isToday ? live.find((h) => !isPausedNow(h) && !isDone(s, h.id, today) && needsFreshStart(h, s)) : undefined;

  const { week, challenge } = challengeOfWeek(today);
  const cp = challenge.progress(s, week);
  const claimed = s.xp.some((e) => e.ref === `hchallenge:${week}`);

  if (s.habits.length === 0) return <FirstHabit />;

  return (
    <Screen tabs>
      <Row between gap={8}>
        <Txt v="displayM" numberOfLines={1} style={{ flexShrink: 1 }}>Habits</Txt>
        <Row gap={8} style={{ flexShrink: 0 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Stats" onPress={() => { tap(); router.push('/stats' as never); }} style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
            <Icon name="chart" size={16} color={colors.textPrimary} />
          </Pressable>
          <Pressable accessibilityLabel={`${s.freezeBank} streak freezes`} onPress={() => { tap(); router.push('/habit/freezes' as never); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, height: 40, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
            <Icon name="snow" size={14} color={s.freezeBank ? '#9CD3F0' : colors.textTertiary} /><Txt v="bodyMStrong">{s.freezeBank}</Txt>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="New habit" onPress={() => { tap(); router.push('/habit/new'); }} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="plus" size={18} color={colors.textOnAccent} strokeWidth={2.6} />
          </Pressable>
        </Row>
      </Row>

      <BuildBreakSwitch />

      {/* The last 7 days: tap to look back. Today is on the right, where your thumb is. */}
      <Row gap={6}>
        {days.map((d) => {
          const on = d === day;
          const st = s.habits.filter((h) => !isArchived(h));
          const p = st.filter((h) => statusOn(h, s, d) !== 'rest' && statusOn(h, s, d) !== 'inactive' && statusOn(h, s, d) !== 'paused' && !isFlexible(h));
          const dn = p.filter((h) => isDone(s, h.id, d)).length;
          const pct = p.length ? dn / p.length : 0;
          return (
            <Pressable key={d} onPress={() => { tap(); setDay(d); setView('day'); }} accessibilityLabel={`${prettyDate(d)}, ${dn} of ${p.length} done`}
              style={{ flex: 1, minWidth: 0, paddingVertical: 8, paddingHorizontal: 2, borderRadius: radius.lg, alignItems: 'center', gap: 4, backgroundColor: on ? colors.accent : colors.glassCard, borderWidth: 1, borderColor: on ? colors.accent : colors.glassBorder }}>
              <Label v="caption" center color={on ? colors.textOnAccent : colors.textTertiary} style={{ alignSelf: 'stretch' }}>{d === today ? 'Today' : dayShort(d)}</Label>
              <Txt v="hudM" color={on ? colors.textOnAccent : colors.textPrimary}>{fromKey(d).getDate()}</Txt>
              <View style={{ height: 12, justifyContent: 'center' }}>
                {p.length > 0 && pct >= 1
                  ? <Icon name="check" size={12} color={on ? colors.textOnAccent : colors.success} strokeWidth={3} />
                  : (
                    <View style={{ width: 20, height: 3, borderRadius: 2, backgroundColor: on ? tint('#000000', 0.15) : colors.bgRaised, overflow: 'hidden' }}>
                      <View style={{ width: `${pct * 100}%`, height: 3, backgroundColor: on ? colors.textOnAccent : colors.accentLight }} />
                    </View>
                  )}
              </View>
            </Pressable>
          );
        })}
      </Row>

      <Row gap={8}>
        <Chip label={isToday ? 'Today' : prettyDate(day)} selected={view === 'day'} onPress={() => setView('day')} />
        <Chip label={`All habits · ${live.length}`} selected={view === 'all'} onPress={() => setView('all')} />
      </Row>

      {view === 'all' ? <AllHabits /> : (
        <>
          {/* Daily summary: progress ring, one clear status line, and today's XP in one place */}
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 16, ...(allDone ? { borderColor: tint(colors.success, 0.35), backgroundColor: tint(colors.success, 0.06) } : null) }}>
            <Ring progress={planned ? doneFixed / planned : 0} size={72} stroke={7} color={allDone ? colors.success : undefined}>
              {allDone
                ? <Icon name="check" size={26} color={colors.success} strokeWidth={2.8} />
                : <Txt v="hudM" allowFontScaling={false}>{doneFixed}/{planned}</Txt>}
            </Ring>
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <Txt v="headingS" numberOfLines={1}>{planned === 0 ? 'Rest day' : allDone ? (isToday ? 'Every habit done' : 'Day complete') : isToday ? `${planned - doneFixed} to go today` : `${doneFixed} of ${planned} done`}</Txt>
              <Txt v="bodyS" color={colors.textSecondary}>
                {planned === 0 ? 'Nothing scheduled. Rest counts too.'
                  : isToday ? (allDone ? (planned >= 2 ? 'Daily bonus earned. See you tomorrow.' : 'See you tomorrow.') : planned >= 2 ? `Finish all for a +${ALL_DONE_XP} XP daily bonus.` : 'One check and the day is yours.')
                    : day === addDays(today, -1) ? 'Forgot something? You can still log yesterday at half XP.' : 'Past days are locked: they show what really happened.'}
              </Txt>
              {isToday && habitXpToday > 0 && (
                <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2, paddingHorizontal: 8, minHeight: 22, borderRadius: radius.pill, backgroundColor: colors.bgElevated }}>
                  <Icon name="bolt" size={11} color={colors.accentLight} />
                  <Txt v="caption" color={colors.accentLight} numberOfLines={1}>+{habitXpToday} XP today</Txt>
                </View>
              )}
            </View>
          </Card>

          {/* Fresh start: gentle, never a guilt trip */}
          {fresh && (() => {
            const best = bestStreakOf(fresh, s);
            const unit = isFlexible(fresh) ? 'week' : 'day';
            return (
              <View style={{ flexDirection: 'row', gap: 12, padding: 14, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
                <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="sun" size={18} color={colors.textPrimary} />
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <Txt v="hudS" color={colors.textSecondary}>FRESH START</Txt>
                  <Txt v="bodyMStrong" numberOfLines={2}>{fresh.title}</Txt>
                  <Txt v="bodyS" color={colors.textSecondary}>Slipped for a couple of days. That’s normal. Just do the smallest version today; two minutes counts.</Txt>
                  {best > 0 && <Txt v="caption" color={colors.textTertiary}>Your best run of {best} {unit}{best === 1 ? '' : 's'} is still yours.</Txt>}
                </View>
              </View>
            );
          })()}

          {groups.todo.length > 0 && <Section title={isToday ? 'To do' : 'Open'} count={groups.todo.length} />}
          {groups.todo.map((h) => <HabitCard key={h.id} habit={h} date={day} />)}

          {groups.missed.length > 0 && <Section title={day === addDays(today, -1) ? 'Not logged' : 'Missed'} count={groups.missed.length} />}
          {groups.missed.map((h) => <HabitCard key={h.id} habit={h} date={day} />)}

          {groups.flexible.length > 0 && isToday && <Section title="This week" count={groups.flexible.length} hint="Any day works" />}
          {isToday && groups.flexible.map((h) => <HabitCard key={h.id} habit={h} date={day} />)}

          {groups.done.length > 0 && <Section title="Done" count={groups.done.length} />}
          {groups.done.map((h) => <HabitCard key={h.id} habit={h} date={day} compact={groups.done.length > 3} />)}

          {groups.rest.length > 0 && (
            <View style={{ gap: 8 }}>
              <Section title="Rest day" count={groups.rest.length} hint="Not scheduled · never counts as missed" />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {groups.rest.map((h) => (
                  <Pressable key={h.id} onPress={() => router.push(`/habit/${h.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
                    <Icon name={h.icon} size={14} color={colors.textTertiary} /><Txt v="bodyS" color={colors.textSecondary}>{h.title}</Txt>
                  </Pressable>
                ))}
              </View>
            </View>
          )}

          {/* Weekly habit challenge */}
          {isToday && (
            <Card>
              <Row between>
                <Row gap={8}><Icon name="swords" size={16} color={colors.accentLight} /><Txt v="hudS" color={colors.accentLight}>WEEKLY CHALLENGE</Txt></Row>
                <Txt v="caption" color={colors.textTertiary}>+{challenge.xp} XP</Txt>
              </Row>
              <Txt v="headingS">{challenge.title}</Txt>
              <Txt v="bodyS" color={colors.textSecondary}>{challenge.detail}</Txt>
              <Row gap={10}>
                <ProgressBar progress={cp.have / cp.need} height={6} style={{ flex: 1 }} />
                <Txt v="caption" color={colors.textSecondary}>{cp.have}/{cp.need}</Txt>
              </Row>
              {cp.have >= cp.need && !claimed && <Button label={`Claim +${challenge.xp} XP`} onPress={() => { if (s.claimReward(`hchallenge:${week}`, challenge.xp, `Weekly challenge: ${challenge.title}`, 'quest')) success(); }} />}
              {claimed && <Txt v="bodyS" color={colors.success}>Completed. A new challenge arrives on Monday.</Txt>}
            </Card>
          )}

          {groups.paused.length > 0 && (
            <Pressable onPress={() => setView('all')} style={{ alignSelf: 'center', padding: 6 }}>
              <Txt v="bodyS" color={colors.textTertiary}>{groups.paused.length} paused habit{groups.paused.length > 1 ? 's' : ''} · manage</Txt>
            </Pressable>
          )}
          <Txt v="caption" color={colors.textTertiary} center>Tap ✓ to record · hold a habit to add a note or time · tap it for history</Txt>
        </>
      )}

      {/* Progress lives on the same page: today's habits up top, the bigger picture below. */}
      <ProgressSection />
    </Screen>
  );
}

function Section({ title, count, hint }: { title: string; count: number; hint?: string }) {
  return (
    <Row between style={{ marginTop: 6 }}>
      <Row gap={8} style={{ flexShrink: 1 }}>
        <Txt v="headingM" numberOfLines={1} style={{ flexShrink: 1 }}>{title}</Txt>
        <View style={{ minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}>
          <Txt v="caption" allowFontScaling={false} color={colors.textSecondary}>{count}</Txt>
        </View>
      </Row>
      {hint && <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{hint}</Txt>}
    </Row>
  );
}

/** Every habit, grouped: active, paused, archived. */
function AllHabits() {
  const s = useApp();
  const active = s.habits.filter((h) => !isArchived(h) && !isPausedNow(h));
  const paused = s.habits.filter((h) => !isArchived(h) && isPausedNow(h));
  const archived = s.habits.filter((h) => isArchived(h));
  const row = (h: Habit, meta: string) => (
    <Card key={h.id} onPress={() => router.push(`/habit/${h.id}`)} style={{ paddingVertical: 12 }}>
      <Row>
        <IconTile icon={h.icon} color={habitColor(h)} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="bodyMStrong">{h.kind === 'break' ? `Avoid: ${h.title}` : h.title}</Txt>
          <Txt v="bodyS" color={colors.textTertiary}>{meta}</Txt>
        </View>
        <Icon name="chevR" size={18} color={colors.textTertiary} />
      </Row>
    </Card>
  );
  return (
    <>
      <SectionHeader title={`Active · ${active.length}`} action="New habit" onAction={() => router.push('/habit/new')} />
      {active.map((h) => row(h, `${scheduleLabel(h)} · ${h.time}${h.private ? ' · private' : ' · shared'}${isFlexible(h) ? ` · ${doneInWeek(h, s, dateKey())}/${target(h)} this week` : ''}`))}
      {paused.length > 0 && <SectionHeader title={`Paused · ${paused.length}`} />}
      {paused.map((h) => row(h, 'Paused · no days count as missed'))}
      {archived.length > 0 && <SectionHeader title={`Archived · ${archived.length}`} />}
      {archived.map((h) => row(h, `Archived ${prettyDate(h.archivedAt!)} · history kept`))}
      {s.routines.length > 0 && <SectionHeader title="Routines" action="New routine" onAction={() => router.push('/routine/new')} />}
      {s.routines.map((r) => (
        <Card key={r.id} onPress={() => router.push(`/routine/${r.id}`)} style={{ paddingVertical: 12 }}>
          <Row><Icon name="clock" size={18} color={colors.accentLight} /><Txt v="bodyMStrong" style={{ flex: 1 }}>{r.name}</Txt><Txt v="bodyS" color={colors.textTertiary}>{r.time} · {r.habitIds.length} habits</Txt></Row>
        </Card>
      ))}
    </>
  );
}

/** First run: pick a suggestion or make your own. */
function FirstHabit() {
  const picks = [SUGGESTED_HABITS[0], SUGGESTED_HABITS[9], SUGGESTED_HABITS[22], SUGGESTED_HABITS[4]];
  return (
    <Screen tabs>
      <Txt v="displayM">Habits</Txt>
      <BuildBreakSwitch />
      <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 24 }}>
        <IconTile icon="flame" color={colors.accent} size={52} />
        <Txt v="headingL" center>Start with one habit</Txt>
        <Txt v="bodyM" color={colors.textSecondary} center>Start small. Tap it off each day.</Txt>
      </Card>
      <SectionHeader title="Popular starting points" />
      {picks.map((p) => (
        <Card key={p.title} onPress={() => router.push(`/habit/new?suggest=${encodeURIComponent(p.title)}` as never)} style={{ paddingVertical: 12 }}>
          <Row><IconTile icon={p.icon} color={colors.accent} /><View style={{ flex: 1 }}><Txt v="bodyMStrong">{p.title}</Txt><Txt v="bodyS" color={colors.textTertiary}>{p.why}</Txt></View><Icon name="plus" size={18} color={colors.textSecondary} /></Row>
        </Card>
      ))}
      <Button label="Create my own habit" icon="plus" onPress={() => router.push('/habit/new')} />
      <ProgressSection />
    </Screen>
  );
}
