import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Heatmap, habitColor, Legend, MilestoneTrack, MonthCalendar, STATUS_LABEL, statusFill, TrendBars } from '@/components/habits';
import { Icon } from '@/components/icon';
import { ProgressBar } from '@/components/rpg';
import { Button, Card, Chip, Empty, IconButton, IconTile, Row, Screen, SectionHeader, success, tap, TopBar, Txt } from '@/components/ui';
import { categoryById } from '@/data/habits';
import { STATS, PILLAR_STAT } from '@/data/goals';
import { pathById, pathOfHabit } from '@/data/paths';
import { addDays, dateKey, fromKey, prettyDate } from '@/lib/dates';
import {
  bestStreakOf, createdKey, freezableDay, isArchived, isFlexible, isPausedNow, MILESTONE_NAME, MILESTONE_XP, needsFreshStart, nextMilestone, prevMilestone,
  rateOf, scheduleLabel, statuses, streakOf, totalDone, weeklyTrend, weekStart, FREEZE_EVERY,
} from '@/lib/habits';
import { XP } from '@/lib/xp';
import { useApp } from '@/store/app';
import { colors, radius, tint } from '@/theme';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const hhmm = (t: number) => new Date(t).toTimeString().slice(0, 5);

/** One habit's full story: streaks, rates, calendar, improvement, milestones and every record. */
export default function HabitDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useApp();
  const [view, setView] = useState<'week' | 'month' | 'year'>('month');
  const [month, setMonth] = useState(dateKey());
  const [allRecords, setAllRecords] = useState(false);
  const h = s.habits.find((x) => x.id === id);
  if (!h) return <Screen><TopBar /><Empty icon="calendar" title="Habit not found" body="It may have been deleted." /></Screen>;

  const today = dateKey();
  const color = habitColor(h);
  const flex = isFlexible(h);
  const unit = flex ? 'week' : 'day';
  const k = streakOf(h, s, today);
  const best = bestStreakOf(h, s, today);
  const next = flex ? null : nextMilestone(k.count);
  const prev = prevMilestone(k.count);
  const w = rateOf(h, s, 7);
  const m = rateOf(h, s, 30);
  const total = totalDone(h, s);
  const trend = weeklyTrend(h, s, 12);
  const known = trend.map((x) => x.pct).filter((x): x is number => x !== null);
  const early = known.slice(0, Math.min(4, Math.floor(known.length / 2)));
  const late = known.slice(-Math.min(4, Math.floor(known.length / 2)));
  const avg = (a: number[]) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : 0);
  const delta = early.length && late.length ? avg(late) - avg(early) : null;
  const freeze = freezableDay(h, s);
  const fresh = needsFreshStart(h, s);
  const cat = categoryById(h.category);
  const stat = PILLAR_STAT[h.pillar];
  const path = pathById(pathOfHabit(h));

  // Records: check-ins, freezes and corrections, newest first. Nothing is ever silently erased.
  type Rec = { date: string; kind: 'done' | 'frozen' | 'corrected'; at?: number; note?: string; late?: boolean; xp?: number; reason?: string };
  const recs: Rec[] = [
    ...(s.completions[h.id] ?? []).map((d): Rec => { const l = s.habitLogs[`${h.id}:${d}`]; return { date: d, kind: 'done', at: l?.at ?? s.completedAt[`${h.id}:${d}`], note: l?.note, late: l?.late, xp: l?.xp }; }),
    ...(s.frozen[h.id] ?? []).map((d): Rec => ({ date: d, kind: 'frozen' })),
    ...s.corrections.filter((c) => c.ref.startsWith(`habit:${h.id}:`)).map((c): Rec => ({ date: c.ref.split(':')[2] ?? dateKey(new Date(c.at)), kind: 'corrected', at: c.at, reason: c.reason })),
  ].sort((a, b) => b.date.localeCompare(a.date) || (b.at ?? 0) - (a.at ?? 0));
  const shown = allRecords ? recs : recs.slice(0, 8);

  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart(today), i));
  const weekSt = statuses(h, s, weekDays);
  const mFirst = month.slice(0, 8) + '01';

  return (
    <Screen>
      <TopBar title="" right={<IconButton icon="edit" label="Edit habit" onPress={() => router.push(`/habit/new?id=${h.id}` as never)} />} />

      <Row>
        <IconTile icon={h.icon} color={color} size={56} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="headingL">{h.kind === 'break' ? `Avoid: ${h.title}` : h.title}</Txt>
          <Txt v="bodyS" color={colors.textTertiary}>{scheduleLabel(h)} · {h.time} · +{XP.habit[h.difficulty]} XP{h.private ? ' · private' : ' · shared'}</Txt>
        </View>
      </Row>
      {(isPausedNow(h) || isArchived(h)) && (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Icon name={isArchived(h) ? 'archive' : 'pause'} size={18} color={colors.textSecondary} />
          <Txt v="bodyS" color={colors.textSecondary} style={{ flex: 1 }}>{isArchived(h) ? 'Archived. History and records are kept.' : 'Paused. No days count as missed while paused.'}</Txt>
          <Pressable onPress={() => { tap(); if (isArchived(h)) s.unarchiveHabit(h.id); else s.resumeHabit(h.id); }}><Txt v="bodyMStrong" color={colors.accent}>{isArchived(h) ? 'Restore' : 'Resume'}</Txt></Pressable>
        </Card>
      )}

      {/* Streak hero */}
      <View style={{ borderRadius: radius.xxl, padding: 18, gap: 14, backgroundColor: tint(color, 0.08), borderWidth: 1, borderColor: tint(color, 0.3) }}>
        <Row between style={{ alignItems: 'flex-end' }}>
          <View>
            <Txt v="hudS" color={colors.textSecondary}>CURRENT STREAK</Txt>
            <Row gap={8} style={{ alignItems: 'flex-end' }}>
              <Icon name="flame" size={34} color={k.count ? color : colors.textTertiary} filled={k.count > 0} />
              <Txt v="hudXL" style={{ lineHeight: 50 }}>{k.count}</Txt>
              <Txt v="bodyM" color={colors.textSecondary} style={{ marginBottom: 8 }}>{unit}{k.count === 1 ? '' : 's'}</Txt>
            </Row>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Txt v="hudS" color={colors.textSecondary}>BEST EVER</Txt>
            <Row gap={4}><Icon name="trophy" size={16} color={best > 0 && best === k.count ? color : colors.textSecondary} /><Txt v="hudL">{best}</Txt></Row>
          </View>
        </Row>
        {next ? (
          <View style={{ gap: 6 }}>
            <ProgressBar progress={(k.count - prev) / (next - prev)} color={color} height={8} />
            <Txt v="caption" color={colors.textSecondary}>{next - k.count} more day{next - k.count === 1 ? '' : 's'} to {MILESTONE_NAME[next]} ({next} days) · +{MILESTONE_XP[next]} bonus XP</Txt>
          </View>
        ) : flex ? (
          <Txt v="caption" color={colors.textSecondary}>Hit {h.perWeek ?? 3} check-ins in a week to grow the streak. Bonus XP at 4, 12 and 52 weeks.</Txt>
        ) : null}
        {k.count > 0 && k.count === best && best >= 3 && <Txt v="bodyS" color={color}>Personal record.</Txt>}
      </View>

      {/* Freeze offer */}
      {freeze && (
        <Card accent="#9CD3F0">
          <Row gap={8}><Icon name="snow" size={16} color="#9CD3F0" /><Txt v="hudS" color="#9CD3F0">STREAK FREEZE</Txt></Row>
          <Txt v="bodyM">{prettyDate(freeze)} was missed. {s.freezeBank > 0 ? `Use a freeze to keep your streak alive (${s.freezeBank} left).` : `You have no freezes right now. You earn one for every ${FREEZE_EVERY} days of streak.`}</Txt>
          {s.freezeBank > 0 && <Button label="Use a freeze" kind="secondary" icon="snow" onPress={() => { if (s.useFreeze(h.id, freeze)) success(); }} />}
        </Card>
      )}
      {fresh && !freeze && (
        <Card accent={color}>
          <Row gap={8}><Icon name="sun" size={16} color={color} /><Txt v="hudS" color={color}>FRESH START</Txt></Row>
          <Txt v="bodyM">Life happens. Restart small: do the easiest version today and build back from day one.</Txt>
          <Txt v="bodyS" color={colors.textSecondary}>Your best of {best} {unit}s and every record below are still yours.</Txt>
        </Card>
      )}

      {/* Stats */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Stat label="Total completed" value={String(total)} />
        <Stat label="This week" value={`${w.pct}%`} sub={`${w.done}/${w.planned}`} />
        <Stat label="Last 30 days" value={`${m.pct}%`} sub={`${m.done}/${m.planned}`} />
        <Stat label={`Since ${fromKey(createdKey(h)).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`} value={String(Math.round((fromKey(today).getTime() - fromKey(createdKey(h)).getTime()) / 86_400_000) + 1)} sub="days" />
      </View>

      {/* Calendar views */}
      <Row gap={8}>
        <Chip label="Week" selected={view === 'week'} onPress={() => setView('week')} />
        <Chip label="Month" selected={view === 'month'} onPress={() => setView('month')} />
        <Chip label="Year" selected={view === 'year'} onPress={() => setView('year')} />
      </Row>
      <Card>
        {view === 'week' && (
          <>
            <Txt v="headingS">This week</Txt>
            <Row between>
              {weekDays.map((d, i) => {
                const st = weekSt[i];
                const l = s.habitLogs[`${h.id}:${d}`];
                return (
                  <Pressable key={d} disabled={!(d === today || d === addDays(today, -1))} onPress={() => router.push(`/habit/log?id=${h.id}&date=${d}` as never)} style={{ alignItems: 'center', gap: 6, width: 40 }} accessibilityLabel={`${prettyDate(d)}: ${STATUS_LABEL[st] || 'upcoming'}`}>
                    <Txt v="caption" color={d === today ? colors.textPrimary : colors.textTertiary}>{['M', 'T', 'W', 'T', 'F', 'S', 'S'][i]}</Txt>
                    <View style={{ width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: statusFill(st, color), borderWidth: d === today ? 1.5 : 0, borderColor: color }}>
                      {st === 'done' ? <Icon name="check" size={16} color={colors.textOnAccent} strokeWidth={3} /> : st === 'frozen' ? <Icon name="snow" size={14} color={colors.bgBase} /> : st === 'missed' ? <Icon name="x" size={12} color={colors.danger} /> : null}
                    </View>
                    <Txt v="caption" color={colors.textTertiary} style={{ fontSize: 9 }}>{l ? hhmm(l.at) : st === 'rest' ? 'rest' : ' '}</Txt>
                  </Pressable>
                );
              })}
            </Row>
          </>
        )}
        {view === 'month' && (
          <>
            <Row between>
              <IconButton icon="chevL" label="Previous month" size={32} onPress={() => setMonth(addDays(mFirst, -1))} />
              <Txt v="headingS">{MONTHS[fromKey(mFirst).getMonth()]} {fromKey(mFirst).getFullYear()}</Txt>
              <IconButton icon="chevR" label="Next month" size={32} onPress={() => { const n = addDays(mFirst, 32).slice(0, 8) + '01'; if (n <= today) setMonth(n); }} />
            </Row>
            <MonthCalendar habit={h} month={mFirst} onPressDay={(d) => { if (d === today || d === addDays(today, -1)) router.push(`/habit/log?id=${h.id}&date=${d}` as never); }} />
          </>
        )}
        {view === 'year' && (
          <>
            <Txt v="headingS">Last 12 months</Txt>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: 'row-reverse' }}>
              <Heatmap habit={h} weeks={53} cell={11} gap={3} />
            </ScrollView>
          </>
        )}
        <Legend color={color} />
      </Card>

      {/* Improvement */}
      <SectionHeader title="Improvement" />
      <Card>
        <Row between>
          <Txt v="bodyS" color={colors.textSecondary}>Weekly completion · last 12 weeks</Txt>
          {delta !== null && <Txt v="bodyMStrong" color={delta >= 0 ? colors.success : colors.textSecondary}>{delta >= 0 ? '▲' : '▼'} {Math.abs(delta)}%</Txt>}
        </Row>
        <TrendBars values={trend.map((x) => x.pct)} color={color} labels={['12 wks ago', '6 wks', 'This week']} />
        <Txt v="caption" color={colors.textTertiary}>{delta === null ? 'Keep going: your trend appears after a couple of weeks.' : delta > 0 ? 'More consistent than at the start of this range.' : delta === 0 ? 'Holding steady.' : 'A bit lower lately. A smaller version of the habit can help.'}</Txt>
      </Card>

      {/* Milestones */}
      {!flex && (
        <>
          <SectionHeader title="Milestones" />
          <Card><MilestoneTrack best={best} current={k.count} color={color} /></Card>
        </>
      )}

      {/* Why + what it trains */}
      {(h.why || h.cue) && (
        <Card>
          {h.why && <><Txt v="hudS" color={colors.accentLight}>MY REASON</Txt><Txt v="bodyM">{h.why}</Txt></>}
          {h.cue && <><Txt v="hudS" color={colors.accentLight}>MY CUE</Txt><Txt v="bodyM" color={colors.textSecondary}>{h.cue}</Txt></>}
        </Card>
      )}
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Icon name={path.icon} size={18} color={colors.accentLight} />
        <Txt v="bodyS" color={colors.textSecondary} style={{ flex: 1 }}>{cat ? `${cat.name} · ` : ''}trains the {path.name} path{stat ? ` and your ${STATS.find((x) => x.id === stat)?.name} stat` : ''}.</Txt>
      </Card>

      {/* Records */}
      <SectionHeader title={`Records · ${recs.length}`} />
      {recs.length === 0 ? <Txt v="bodyS" color={colors.textTertiary}>Your first check-in will show up here.</Txt> : (
        <Card style={{ gap: 0, paddingVertical: 6 }}>
          {shown.map((r, i) => (
            <Pressable key={`${r.kind}-${r.date}-${i}`} disabled={r.kind !== 'done' || !(r.date === today || r.date === addDays(today, -1))} onPress={() => router.push(`/habit/log?id=${h.id}&date=${r.date}` as never)}
              style={{ flexDirection: 'row', gap: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: colors.borderSubtle }}>
              <View style={{ width: 26, height: 26, borderRadius: 9, marginTop: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: r.kind === 'done' ? color : r.kind === 'frozen' ? tint('#9CD3F0', 0.75) : colors.bgElevated }}>
                <Icon name={r.kind === 'done' ? 'check' : r.kind === 'frozen' ? 'snow' : 'refresh'} size={13} color={r.kind === 'corrected' ? colors.textSecondary : colors.bgBase} strokeWidth={2.6} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Row between>
                  <Txt v="bodyMStrong" color={r.kind === 'corrected' ? colors.textSecondary : colors.textPrimary}>{prettyDate(r.date)}</Txt>
                  <Txt v="caption" color={colors.textTertiary}>{r.kind === 'done' ? `${r.at ? hhmm(r.at) : ''}${r.xp ? ` · +${r.xp} XP` : ''}` : r.kind === 'frozen' ? 'Freeze used' : 'Correction'}</Txt>
                </Row>
                {r.late && <Txt v="caption" color={colors.textTertiary}>Logged the next day</Txt>}
                {r.kind === 'corrected' && <Txt v="caption" color={colors.textTertiary}>Check-in undone: {r.reason?.toLowerCase()}</Txt>}
                {r.note && <Txt v="bodyS" color={colors.textSecondary}>“{r.note}”</Txt>}
              </View>
            </Pressable>
          ))}
          {recs.length > 8 && (
            <Pressable onPress={() => setAllRecords(!allRecords)} style={{ paddingVertical: 10, alignItems: 'center' }}>
              <Txt v="bodyMStrong" color={colors.accentLight}>{allRecords ? 'Show less' : `Show all ${recs.length}`}</Txt>
            </Pressable>
          )}
        </Card>
      )}
      {!isArchived(h) && (statuses(h, s, [today])[0] === 'pending' || statuses(h, s, [today])[0] === 'rest') && (
        <Button label={`Record today · +${XP.habit[h.difficulty]} XP`} icon="check" onPress={() => router.push(`/habit/log?id=${h.id}&date=${today}` as never)} />
      )}
    </Screen>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <View style={{ width: '48.5%', flexGrow: 1, padding: 14, gap: 2, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
      <Txt v="caption" color={colors.textTertiary}>{label}</Txt>
      <Row gap={6} style={{ alignItems: 'flex-end' }}>
        <Txt v="hudL">{value}</Txt>
        {sub && <Txt v="caption" color={colors.textTertiary} style={{ marginBottom: 5 }}>{sub}</Txt>}
      </Row>
    </View>
  );
}
