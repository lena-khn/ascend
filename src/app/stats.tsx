import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { Heatmap, TrendBars } from '@/components/habits';
import { ACHIEVEMENTS } from '@/data/content';
import { Icon, type IconName } from '@/components/icon';
import { Card, Row, Screen, tap, TopBar, Txt } from '@/components/ui';
import { RING_DAYS, YearRing, type RingDay } from '@/components/year-ring';
import { addDays, dateKey, fromKey, prettyDate } from '@/lib/dates';
import { bestStreakOf, isArchived, isFlexible, nextMilestone, rateOf, statusOn, streakOf } from '@/lib/habits';
import { dayStats, streak, useApp } from '@/store/app';
import { colors, fonts, radius, tint } from '@/theme';

const N = RING_DAYS;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const STREAK_MILESTONES = [3, 7, 14, 21, 30, 60, 90, 180, 365];
type Tab = 'overview' | 'habits' | 'calendar' | 'milestones';
type Day = RingDay;

/** The last 365 days, from the real records. Recomputed only when the history itself changes. */
function useYear() {
  const habits = useApp((x) => x.habits);
  const completions = useApp((x) => x.completions);
  const recovered = useApp((x) => x.recovered);
  const paused = useApp((x) => x.paused);
  const skipped = useApp((x) => x.skipped);
  const bestStreak = useApp((x) => x.bestStreak);
  const today = dateKey();
  return useMemo(() => {
    const s = { habits, completions, recovered, paused, skipped };
    const days: Day[] = Array.from({ length: N }, (_, i) => {
      const date = addDays(today, i - (N - 1));
      const st = dayStats(s, date);
      return { date, planned: st.planned, done: st.done, perfect: st.planned > 0 && st.done >= st.planned, active: st.done > 0 || st.recovered, inStreak: false };
    });
    // Mark runs of active days (rest days without a check-in don't break a run).
    let best = 0;
    let run = 0;
    for (const d of days) {
      if (d.active) { run++; best = Math.max(best, run); } else if (d.planned > 0 && d.date !== today) run = 0;
    }
    for (let i = N - 1, on = true; i >= 0; i--) { if (days[i].active) days[i].inStreak = on; else if (days[i].planned > 0 && days[i].date !== today) on = false; }
    for (let i = 0; i < N; i++) if (days[i].active && ((i > 0 && days[i - 1].active) || (i < N - 1 && days[i + 1].active))) days[i].inStreak = true;
    const planned = days.reduce((a, d) => a + d.planned, 0);
    const done = days.reduce((a, d) => a + Math.min(d.done, d.planned || d.done), 0);
    return {
      days,
      perfect: days.filter((d) => d.perfect).length,
      active: days.filter((d) => d.active).length,
      rate: planned ? Math.round((done / planned) * 100) : 0,
      best: Math.max(best, bestStreak),
      current: streak(s),
    };
  }, [habits, completions, recovered, paused, skipped, bestStreak, today]);
}

function Tile({ icon, value, label }: { icon: IconName; value: string; label: string }) {
  return (
    <View style={{ width: '48.5%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
      <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={18} color={colors.textPrimary} />
      </View>
      <View style={{ flex: 1 }}>
        <Txt v="hudL" style={{ fontSize: 24, lineHeight: 28 }}>{value}</Txt>
        <Txt v="bodyS" color={colors.textSecondary} numberOfLines={1}>{label}</Txt>
      </View>
    </View>
  );
}

/** Recent streak milestones from the achievement log, newest first. */
const STREAK_BADGES = ['streak-3', 'streak-7', 'streak-14', 'streak-21', 'streak-30', 'streak-60', 'streak-90', 'streak-180', 'streak-365', 'three-days', 'week-strong', 'month-strong', 'perfect-week', 'back-on-it'];

function Consistency({ label, pct, sub }: { label: string; pct: number; sub: string }) {
  return (
    <View style={{ flex: 1, gap: 8 }}>
      <Row between><Txt v="bodyS" color={colors.textSecondary}>{label}</Txt><Txt v="bodyMStrong">{pct}%</Txt></Row>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.bgRaised, overflow: 'hidden' }}><View style={{ width: `${pct}%`, height: 6, backgroundColor: colors.accent }} /></View>
      <Txt v="caption" color={colors.textTertiary}>{sub}</Txt>
    </View>
  );
}

/** Streaks: the current streak first, then the record of how you got here. */
export default function Streaks() {
  const s = useApp();
  const [tab, setTab] = useState<Tab>('overview');
  const y = useYear();
  const today = dateKey();
  const t = dayStats(s, today);
  const range = (n: number) => y.days.slice(-n).reduce((a, d) => ({ p: a.p + d.planned, d: a.d + Math.min(d.done, d.planned) }), { p: 0, d: 0 });
  const w = range(7);
  const m = range(30);
  const next = STREAK_MILESTONES.find((x) => x > y.current);
  const recent = ACHIEVEMENTS.filter((a) => STREAK_BADGES.includes(a.id) && s.achievements[a.id]).sort((a, b) => s.achievements[b.id] - s.achievements[a.id]).slice(0, 4);

  return (
    <Screen>
      <TopBar title="" />
      <Txt v="displayL" style={{ marginTop: -12 }}>Streaks</Txt>
      <View style={{ flexDirection: 'row', padding: 4, borderRadius: radius.pill, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
        {(['overview', 'habits', 'calendar', 'milestones'] as Tab[]).map((x) => (
          <Pressable key={x} accessibilityRole="tab" accessibilityState={{ selected: tab === x }} onPress={() => { tap(); setTab(x); }}
            style={{ flex: 1, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: tab === x ? colors.accent : 'transparent' }}>
            <Txt v="bodyMStrong" color={tab === x ? colors.textOnAccent : colors.textSecondary}>{x[0].toUpperCase() + x.slice(1)}</Txt>
          </Pressable>
        ))}
      </View>

      {tab === 'overview' && (
        <>
          <Card style={{ gap: 6, paddingTop: 18 }}>
            <Row between>
              <Txt v="hudS" color={colors.textSecondary}>LAST 365 DAYS</Txt>
              <View style={{ height: 28, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.accentSoft, justifyContent: 'center' }}>
                <Txt v="bodyS" style={{ fontFamily: fonts.semibold }}>Best {y.best} days</Txt>
              </View>
            </Row>
            <YearRing days={y.days} current={y.current} />
            {next && (
              <View style={{ gap: 6 }}>
                <Row between><Txt v="bodyS" color={colors.textSecondary}>Next milestone: {next} days</Txt><Txt v="bodyS" color={colors.textSecondary}>{next - y.current} to go</Txt></Row>
                <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.bgRaised, overflow: 'hidden' }}><View style={{ width: `${(y.current / next) * 100}%`, height: 6, backgroundColor: colors.accent }} /></View>
              </View>
            )}
          </Card>

          <Pressable onPress={() => router.push('/habits')} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
            <View style={{ flex: 1, gap: 6 }}>
              <Row between><Txt v="bodyMStrong">Today</Txt><Txt v="bodyMStrong">{t.done}/{t.planned}</Txt></Row>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.bgRaised, overflow: 'hidden' }}><View style={{ width: `${t.planned ? (t.done / t.planned) * 100 : 0}%`, height: 6, backgroundColor: colors.accent }} /></View>
              <Txt v="caption" color={colors.textTertiary}>{t.planned === 0 ? 'Rest day — nothing scheduled.' : t.done >= t.planned ? 'Every habit done. Streak safe.' : `${t.planned - t.done} left to keep the day perfect.`}</Txt>
            </View>
            <Icon name="chevR" size={16} color={colors.textTertiary} />
          </Pressable>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <Tile icon="trophy" value={String(y.best)} label="Best streak" />
            <Tile icon="calendar" value={String(y.active)} label="Successful days" />
            <Tile icon="flag" value={String(y.perfect)} label="Perfect days" />
            <Tile icon="chart" value={`${y.rate}%`} label="Completion" />
          </View>

          <Card>
            <Txt v="headingS">Consistency</Txt>
            <Row gap={16} style={{ alignItems: 'flex-start' }}>
              <Consistency label="This week" pct={w.p ? Math.round((w.d / w.p) * 100) : 0} sub={`${w.d} of ${w.p} scheduled`} />
              <Consistency label="Last 30 days" pct={m.p ? Math.round((m.d / m.p) * 100) : 0} sub={`${m.d} of ${m.p} scheduled`} />
            </Row>
          </Card>

          {recent.length > 0 && (
            <Card style={{ gap: 10 }}>
              <Row between><Txt v="headingS">Recent streak achievements</Txt><Pressable onPress={() => setTab('milestones')}><Txt v="bodyS" color={colors.textSecondary}>All</Txt></Pressable></Row>
              {recent.map((a) => (
                <Row key={a.id} gap={12}>
                  <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}><Icon name="flame" size={14} color={colors.textPrimary} /></View>
                  <View style={{ flex: 1 }}><Txt v="bodyMStrong">{a.name}</Txt><Txt v="caption" color={colors.textTertiary}>{a.detail}</Txt></View>
                  <Txt v="caption" color={colors.textTertiary}>{new Date(s.achievements[a.id]).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</Txt>
                </Row>
              ))}
            </Card>
          )}
        </>
      )}
      {tab === 'habits' && <HabitStreaks />}
      {tab === 'calendar' && <><Calendar /><YearGrid days={y.days} /></>}
      {tab === 'milestones' && <Milestones best={y.best} current={y.current} />}
    </Screen>
  );
}

/** Every habit's streak, record, week and month, and how far to its next milestone. */
function HabitStreaks() {
  const s = useApp();
  const list = s.habits.filter((h) => !isArchived(h)).map((h) => ({ h, cur: streakOf(h, s), best: bestStreakOf(h, s), w: rateOf(h, s, 7), m: rateOf(h, s, 30) })).sort((a, b) => b.cur.count - a.cur.count || b.best - a.best);
  if (list.length === 0) return <Txt v="bodyS" color={colors.textTertiary}>Create a habit to start a streak.</Txt>;
  return (
    <>
      {list.map(({ h, cur, best: b, w, m }) => {
        const nm = isFlexible(h) ? null : nextMilestone(cur.count);
        return (
          <Pressable key={h.id} onPress={() => router.push(`/habit/${h.id}`)} style={{ gap: 10, padding: 14, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
            <Row between>
              <Row gap={8} style={{ flex: 1 }}><Icon name={h.icon} size={16} color={colors.textSecondary} /><Txt v="bodyMStrong" numberOfLines={1} style={{ flex: 1 }}>{h.title}</Txt></Row>
              <Row gap={4}><Icon name="flame" size={14} color={cur.count ? colors.textPrimary : colors.textTertiary} filled={cur.count > 0} /><Txt v="hudM">{cur.count}</Txt><Txt v="bodyS" color={colors.textTertiary}>{cur.unit}{cur.count === 1 ? '' : 's'}</Txt></Row>
            </Row>
            <Heatmap habit={h} cell={8} gap={2} />
            <Row between>
              <Txt v="caption" color={colors.textTertiary}>Longest {b}</Txt>
              <Txt v="caption" color={colors.textTertiary}>Week {w.pct}%</Txt>
              <Txt v="caption" color={colors.textTertiary}>Month {m.pct}%</Txt>
              <Txt v="caption" color={colors.textTertiary}>{nm ? `${nm - cur.count} to ${nm}` : cur.count >= b && b > 0 ? 'Record' : '—'}</Txt>
            </Row>
          </Pressable>
        );
      })}
    </>
  );
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Month calendar across all habits. Tap a day to see exactly what happened. */
function Calendar() {
  const s = useApp();
  const today = dateKey();
  const [month, setMonth] = useState(today.slice(0, 8) + '01');
  const [sel, setSel] = useState(today);
  const start = addDays(month, -((fromKey(month).getDay() + 6) % 7));
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const rows = cells[35].slice(0, 7) === month.slice(0, 7) ? 6 : 5;
  const mIdx = fromKey(month).getMonth();
  const fill = (d: string) => {
    const st = dayStats(s, d);
    if (st.paused) return { bg: 'transparent', fg: colors.textTertiary, ring: false };
    if (d > today) return { bg: 'transparent', fg: colors.textSecondary, ring: st.planned > 0 };
    if (st.planned > 0 && st.done >= st.planned) return { bg: colors.accent, fg: colors.textOnAccent, ring: false };
    if (st.done > 0) return { bg: tint('#FFFFFF', 0.28), fg: colors.textPrimary, ring: false };
    if (st.planned > 0 && d < today) return { bg: tint(colors.danger, 0.22), fg: colors.textPrimary, ring: false };
    return { bg: colors.bgElevated, fg: colors.textTertiary, ring: false };
  };
  const day = sel;
  const habits = s.habits.filter((h) => !isArchived(h) || (h.archivedAt && h.archivedAt > day));
  const detail = habits.map((h) => ({ h, st: statusOn(h, s, day, today) })).filter((x) => x.st !== 'inactive');
  const label: Record<string, string> = { done: 'Done', missed: 'Missed', pending: 'Open', rest: 'Rest day', skipped: 'Skipped', paused: 'Paused', frozen: 'Freeze used', future: 'Scheduled', inactive: '' };

  return (
    <>
      <Card style={{ gap: 10 }}>
        <Row between>
          <Pressable accessibilityLabel="Previous month" hitSlop={8} onPress={() => setMonth(addDays(month, -1).slice(0, 8) + '01')}><Icon name="chevL" size={18} /></Pressable>
          <Txt v="headingS">{MONTH_NAMES[mIdx]} {month.slice(0, 4)}</Txt>
          <Pressable accessibilityLabel="Next month" hitSlop={8} onPress={() => setMonth(addDays(month, 40).slice(0, 8) + '01')}><Icon name="chevR" size={18} /></Pressable>
        </Row>
        <View style={{ flexDirection: 'row' }}>{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => <Txt key={i} v="caption" color={colors.textTertiary} center style={{ flex: 1 }}>{x}</Txt>)}</View>
        {Array.from({ length: rows }, (_, r) => (
          <View key={r} style={{ flexDirection: 'row', gap: 6 }}>
            {cells.slice(r * 7, r * 7 + 7).map((d) => {
              const f = fill(d);
              const inMonth = fromKey(d).getMonth() === mIdx;
              return (
                <Pressable key={d} accessibilityLabel={prettyDate(d)} onPress={() => { tap(); setSel(d); }}
                  style={{ flex: 1, aspectRatio: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: f.bg, borderWidth: d === sel ? 2 : f.ring ? 1 : 0, borderColor: d === sel ? colors.textPrimary : colors.borderStrong, opacity: inMonth ? 1 : 0.3 }}>
                  <Txt v="caption" color={f.fg}>{fromKey(d).getDate()}</Txt>
                </Pressable>
              );
            })}
          </View>
        ))}
        <Row gap={12} style={{ flexWrap: 'wrap' }}>
          {[[colors.accent, 'All done'], [tint('#FFFFFF', 0.28), 'Some done'], [tint(colors.danger, 0.22), 'Missed'], [colors.bgElevated, 'Rest day']].map(([c, l]) => (
            <Row key={l} gap={5}><View style={{ width: 9, height: 9, borderRadius: 3, backgroundColor: c }} /><Txt v="caption" color={colors.textTertiary}>{l}</Txt></Row>
          ))}
          <Row gap={5}><View style={{ width: 9, height: 9, borderRadius: 3, borderWidth: 1, borderColor: colors.borderStrong }} /><Txt v="caption" color={colors.textTertiary}>Scheduled</Txt></Row>
        </Row>
      </Card>

      <Card style={{ gap: 8 }}>
        <Txt v="headingS">{day === today ? 'Today' : prettyDate(day)}</Txt>
        {detail.length === 0 && <Txt v="bodyS" color={colors.textTertiary}>No habits existed on this day.</Txt>}
        {detail.map(({ h, st }) => {
          const log = s.habitLogs[`${h.id}:${day}`];
          return (
            <Pressable key={h.id} onPress={() => router.push(`/habit/${h.id}`)}>
              <Row gap={10}>
                <View style={{ width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: st === 'done' ? colors.accent : 'transparent', borderWidth: st === 'done' ? 0 : 1.5, borderColor: st === 'missed' ? colors.danger : colors.borderStrong }}>
                  {st === 'done' && <Icon name="check" size={11} color={colors.textOnAccent} strokeWidth={3} />}
                </View>
                <Txt v="bodyM" style={{ flex: 1 }} numberOfLines={1}>{h.title}</Txt>
                <Txt v="bodyS" color={st === 'missed' ? colors.danger : colors.textTertiary}>{st === 'done' && log ? new Date(log.at).toTimeString().slice(0, 5) : label[st]}</Txt>
              </Row>
              {log?.note && <Txt v="caption" color={colors.textTertiary} style={{ marginLeft: 28 }}>“{log.note}”</Txt>}
            </Pressable>
          );
        })}
      </Card>
    </>
  );
}

function Milestones({ best, current }: { best: number; current: number }) {
  const s = useApp();
  const next = STREAK_MILESTONES.find((m) => m > current);
  const habitHits = (m: number) => s.habits.filter((h) => !isFlexible(h) && bestStreakOf(h, s) >= m).length;
  return (
    <>
      {next && (
        <Card>
          <Txt v="bodyS" color={colors.textSecondary}>Next milestone</Txt>
          <Txt v="headingL">{next} days <Txt v="bodyM" color={colors.textSecondary}>· {next - current} to go</Txt></Txt>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.bgRaised, overflow: 'hidden' }}>
            <View style={{ width: `${(current / next) * 100}%`, height: 6, backgroundColor: colors.accent }} />
          </View>
        </Card>
      )}
      {STREAK_MILESTONES.map((m) => {
        const got = best >= m;
        const n = habitHits(m);
        return (
          <Row key={m} gap={14} style={{ paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.borderSubtle }}>
            <View style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: got ? colors.accent : 'transparent', borderWidth: 1.5, borderColor: got ? colors.accent : colors.borderStrong }}>
              <Txt v="hudM" color={got ? colors.textOnAccent : colors.textTertiary}>{m}</Txt>
            </View>
            <View style={{ flex: 1 }}>
              <Txt v="bodyMStrong" color={got ? colors.textPrimary : colors.textSecondary}>{m}-day streak</Txt>
              <Txt v="bodyS" color={colors.textTertiary}>{got ? 'Reached' : `${Math.max(0, m - current)} days from here`}{n ? ` · ${n} habit${n > 1 ? 's' : ''} got there` : ''}</Txt>
            </View>
            {got && <Icon name="check" size={18} color={colors.textPrimary} />}
          </Row>
        );
      })}
    </>
  );
}

function YearGrid({ days }: { days: Day[] }) {
  const scroller = useRef<ScrollViewInstance>(null);
  const cell = 11;
  const gap = 3;
  const today = dateKey();
  // Pad the start so columns are Monday–Sunday weeks.
  const lead = (fromKey(days[0].date).getDay() + 6) % 7;
  const cols = Math.ceil((lead + days.length) / 7);
  const months = Array.from({ length: 12 }, (_, k) => {
    const d = fromKey(today);
    d.setMonth(d.getMonth() - 11 + k);
    const key = dateKey(d).slice(0, 7);
    const ds = days.filter((x) => x.date.startsWith(key));
    const p = ds.reduce((a, x) => a + x.planned, 0);
    const dn = ds.reduce((a, x) => a + Math.min(x.done, x.planned || x.done), 0);
    return { label: MONTHS[d.getMonth()], pct: p ? Math.round((dn / p) * 100) : null };
  });
  return (
    <>
      <Card>
        <Txt v="headingS">Every day of the year</Txt>
        <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false} onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: false })} contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end' }}>
          <Svg width={cols * (cell + gap)} height={7 * (cell + gap)}>
            {days.map((d, i) => {
              const k = i + lead;
              const ratio = d.planned ? Math.min(1, d.done / d.planned) : d.active ? 1 : 0;
              const fill = d.perfect ? colors.accent : d.done > 0 ? tint('#FFFFFF', 0.2 + ratio * 0.5) : d.planned > 0 ? colors.bgRaised : colors.bgElevated;
              return <Rect key={d.date} x={Math.floor(k / 7) * (cell + gap)} y={(k % 7) * (cell + gap)} width={cell} height={cell} rx={3} fill={fill} stroke={d.date === today ? colors.textPrimary : undefined} />;
            })}
          </Svg>
        </ScrollView>
        <Txt v="caption" color={colors.textTertiary}>Brighter = more of that day’s habits done. Rows run Monday to Sunday.</Txt>
      </Card>
      <Card>
        <Txt v="headingS">Completion by month</Txt>
        <TrendBars values={months.map((m) => m.pct)} color={colors.accent} labels={[months[0].label, months[6].label, months[11].label]} />
      </Card>
    </>
  );
}
