import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Crest } from '@/components/character';
import { habitColor } from '@/components/habits';
import { Icon, type IconName } from '@/components/icon';
import { ProgressBar } from '@/components/rpg';
import { Card, Chip, Row, Screen, tap, Txt } from '@/components/ui';
import { WeekBars } from '@/components/week-bars';
import { ACHIEVEMENTS } from '@/data/content';
import { addDays, dateKey, fromKey, lastDays } from '@/lib/dates';
import { isArchived, rateOf, streakOf, weekStart } from '@/lib/habits';
import { planDoneThisWeek, planWeek } from '@/lib/plan-setup';
import { levelFromXp } from '@/lib/xp';
import { dayStats, rankOf, streak, totalXp, useApp } from '@/store/app';
import { colors, radius, tint } from '@/theme';

type Period = 'week' | 'month';
type S = ReturnType<typeof useApp.getState>;

/** Planned vs done over a list of days, plus full days, XP and guided missions in that span. */
function summary(s: S, days: string[]) {
  let planned = 0, done = 0, full = 0;
  for (const d of days) {
    const st = dayStats(s, d);
    planned += st.planned;
    done += Math.min(st.done, st.planned);
    if (st.planned > 0 && st.done >= st.planned) full++;
  }
  const set = new Set(days);
  const checkIns = Object.values(s.completions).reduce((a, l) => a + l.filter((d) => set.has(d)).length, 0);
  const missions = s.habits.filter((h) => h.mission).reduce((a, h) => a + (s.completions[h.id] ?? []).filter((d) => set.has(d)).length, 0);
  const xp = s.xp.filter((e) => set.has(e.date)).reduce((a, e) => a + e.amount, 0);
  return { planned, done, full, checkIns, missions, xp, pct: planned ? Math.round((done / planned) * 100) : 0 };
}

/**
 * Progress: one place to see how you're improving. Today, this week or month, streaks, each habit's
 * consistency, level and XP, goals and achievements — then deeper views one tap away.
 */
export default function Progress() {
  const s = useApp();
  const [period, setPeriod] = useState<Period>('week');
  const today = dateKey();
  const lv = levelFromXp(totalXp(s));
  const rk = rankOf(s);
  const cur = streak(s);
  const best = Math.max(s.bestStreak, cur);
  const t = dayStats(s, today);

  const days = period === 'week' ? lastDays(7) : lastDays(30);
  const prevDays = period === 'week' ? lastDays(7, addDays(today, -7)) : lastDays(30, addDays(today, -30));
  const now = summary(s, days);
  const before = summary(s, prevDays);
  const diff = now.pct - before.pct;

  const habits = s.habits.filter((h) => !isArchived(h)).map((h) => ({ h, rate: rateOf(h, s, period === 'week' ? 7 : 30, today), k: streakOf(h, s, today) }))
    .sort((a, b) => b.rate.pct - a.rate.pct);
  const goals = s.goals.filter((g) => !g.completedAt);
  const got = ACHIEVEMENTS.filter((a) => s.achievements[a.id]).sort((a, b) => s.achievements[b.id] - s.achievements[a.id]);

  return (
    <Screen tabs>
      <Txt v="displayM">Progress</Txt>

      {/* Today */}
      <Card style={{ gap: 10 }}>
        <Row between>
          <Txt v="headingS">Today</Txt>
          <Txt v="bodyS" color={colors.textSecondary}>{t.paused ? 'Paused' : t.planned ? `${Math.min(t.done, t.planned)} of ${t.planned} habits` : 'Rest day'}</Txt>
        </Row>
        <ProgressBar progress={t.planned ? Math.min(1, t.done / t.planned) : 0} height={8} color={colors.accent} />
      </Card>

      {/* My plan: this week's missions against the plan's weekly target */}
      {s.plan && (() => {
        const w = planWeek(s.plan, today);
        const done = planDoneThisWeek(s, today);
        const target = s.plan.weeklyTarget ?? 0;
        return (
          <Card onPress={() => router.push('/your-plan' as never)} style={{ gap: 10 }}>
            <Row between>
              <Txt v="headingS" numberOfLines={1} style={{ flex: 1 }}>My plan{w ? ` · week ${w.week} of ${w.of}` : ''}</Txt>
              <Txt v="bodyS" color={colors.textSecondary}>{s.plan.status === 'paused' ? 'Paused' : target ? `${done} of ${target} this week` : `${done} this week`}</Txt>
            </Row>
            <ProgressBar progress={target ? Math.min(1, done / target) : 0} height={6} color={colors.accent} />
            {w && <ProgressBar progress={Math.min(1, w.week / w.of)} height={3} />}
          </Card>
        );
      })()}

      {/* Streak */}
      <Card onPress={() => router.push('/stats' as never)} style={{ gap: 12 }}>
        <Row between>
          <Txt v="headingS">Streak</Txt>
          <Row gap={2}><Txt v="bodyS" color={colors.textSecondary}>Calendar & milestones</Txt><Icon name="chevR" size={13} color={colors.textTertiary} /></Row>
        </Row>
        <Row gap={0} style={{ alignItems: 'stretch' }}>
          <Stat icon="flame" value={`${cur}`} label={cur === 1 ? 'day now' : 'days now'} />
          <Stat icon="trophy" value={`${best}`} label="best ever" divider />
          <Stat icon="snow" value={`${s.freezeBank}`} label={s.freezeBank === 1 ? 'freeze saved' : 'freezes saved'} divider />
        </Row>
        <Txt v="caption" color={colors.textTertiary}>A day counts when you complete at least one habit. Rest days and paused days never break it. Every 7 days in a row earns a streak freeze.</Txt>
      </Card>

      {/* Week / month */}
      <Row gap={8}>
        <Chip label="This week" selected={period === 'week'} onPress={() => setPeriod('week')} />
        <Chip label="Last 30 days" selected={period === 'month'} onPress={() => setPeriod('month')} />
      </Row>
      <Card style={{ gap: 14 }}>
        <Row between style={{ alignItems: 'flex-end' }}>
          <View style={{ gap: 2 }}>
            <Txt v="caption" color={colors.textTertiary}>Consistency</Txt>
            <Txt v="hudXL" style={{ fontSize: 38, lineHeight: 42 }}>{now.pct}%</Txt>
          </View>
          {before.planned > 0 && now.planned > 0 && (
            <Txt v="bodyS" color={diff >= 0 ? colors.success : colors.textSecondary}>{diff >= 0 ? `▲ ${diff}` : `▼ ${-diff}`} pts vs previous {period === 'week' ? 'week' : '30 days'}</Txt>
          )}
        </Row>
        <Txt v="bodyS" color={colors.textSecondary}>{now.planned ? `${now.done} of ${now.planned} scheduled habits done · ${now.full} full day${now.full === 1 ? '' : 's'}` : 'Nothing was scheduled in this period.'}</Txt>
        {period === 'week' ? <WeekBars days={7} /> : <MonthGrid s={s} />}
        <View style={{ height: 1, backgroundColor: colors.borderSubtle }} />
        <Row gap={0} style={{ alignItems: 'stretch' }}>
          <Stat value={`${now.checkIns}`} label="habits done" />
          <Stat value={`${now.missions}`} label="missions done" divider />
          <Stat value={now.xp.toLocaleString('en-US')} label="XP earned" divider />
        </Row>
      </Card>

      {/* Habit by habit */}
      {habits.length > 0 && (
        <View style={{ gap: 8 }}>
          <Txt v="headingM">Habit consistency</Txt>
          <View style={{ borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder, overflow: 'hidden' }}>
            {habits.map(({ h, rate, k }, i) => (
              <Pressable key={h.id} accessibilityRole="button" accessibilityLabel={`${h.title}: ${rate.pct}% done, ${k.count} ${k.unit} streak. Open history.`} onPress={() => { tap(); router.push(`/habit/${h.id}`); }}
                style={({ pressed }) => ({ gap: 6, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderColor: colors.borderSubtle, opacity: pressed ? 0.7 : 1 })}>
                <Row between gap={8}>
                  <Txt v="bodyMStrong" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>{h.title}</Txt>
                  <Txt v="caption" color={colors.textTertiary}>{k.count}{k.unit === 'week' ? 'w' : 'd'} streak</Txt>
                  <Txt v="bodyMStrong" style={{ width: 44, textAlign: 'right' }}>{rate.pct}%</Txt>
                </Row>
                <ProgressBar progress={rate.pct / 100} height={4} color={habitColor(h)} />
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {/* Level & XP */}
      <Card onPress={() => router.push('/character')} style={{ gap: 10 }}>
        <Row gap={12}>
          <Crest stage={rk.index} size={40} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt v="headingS" numberOfLines={1}>Level {lv.level} · {rk.rank.name}</Txt>
            <Txt v="bodyS" color={colors.textSecondary} numberOfLines={1}>{totalXp(s).toLocaleString('en-US')} XP in total · {lv.toNext.toLocaleString('en-US')} to level {lv.level + 1}</Txt>
          </View>
          <Icon name="chevR" size={16} color={colors.textTertiary} />
        </Row>
        <ProgressBar progress={lv.progress} height={6} />
      </Card>

      {/* Goals */}
      <Card onPress={() => router.push('/journey?s=goals' as never)} style={{ gap: 10 }}>
        <Row between><Txt v="headingS">Goals</Txt><Icon name="chevR" size={16} color={colors.textTertiary} /></Row>
        {goals.length === 0 ? <Txt v="bodyS" color={colors.textSecondary}>No active goals. Set one in Journey → Goals.</Txt> : goals.slice(0, 4).map((g) => {
          const d = g.milestones.filter((m) => m.done).length;
          return (
            <View key={g.id} style={{ gap: 4 }}>
              <Row between gap={8}><Txt v="bodyM" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>{g.title}</Txt><Txt v="caption" color={colors.textTertiary}>{d}/{g.milestones.length} steps</Txt></Row>
              <ProgressBar progress={g.milestones.length ? d / g.milestones.length : 0} height={4} color={colors.accent} />
            </View>
          );
        })}
      </Card>

      {/* Achievements */}
      <Card onPress={() => router.push('/achievements')} style={{ gap: 10 }}>
        <Row between><Txt v="headingS">Achievements · {got.length} of {ACHIEVEMENTS.length}</Txt><Icon name="chevR" size={16} color={colors.textTertiary} /></Row>
        {got.length ? got.slice(0, 3).map((a) => (
          <Row key={a.id} gap={10}><Icon name="star" size={16} color={colors.legendary} /><Txt v="bodyM" numberOfLines={1} style={{ flex: 1 }}>{a.name}</Txt></Row>
        )) : <Txt v="bodyS" color={colors.textSecondary}>Complete your first habit to earn one.</Txt>}
      </Card>

      {/* Deeper views */}
      <View style={{ gap: 8 }}>
        <Txt v="headingM">More detail</Txt>
        <View style={{ borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder, overflow: 'hidden' }}>
          {([
            ['calendar', 'Streaks & year calendar', '/stats'],
            ['clock', 'Completion history', '/history'],
            ['bolt', 'XP history', '/xp'],
            ['target', 'Skills', '/tree'],
            ['note', 'Daily report', '/report'],
          ] as [IconName, string, string][]).map(([icon, label, href], i) => (
            <Pressable key={href} accessibilityRole="button" onPress={() => { tap(); router.push(href as never); }}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderColor: colors.borderSubtle, backgroundColor: pressed ? colors.bgElevated : 'transparent' })}>
              <Icon name={icon} size={17} color={colors.textSecondary} />
              <Txt v="bodyM" style={{ flex: 1 }}>{label}</Txt>
              <Icon name="chevR" size={14} color={colors.textTertiary} />
            </Pressable>
          ))}
        </View>
      </View>
    </Screen>
  );
}

function Stat({ value, label, icon, divider }: { value: string; label: string; icon?: IconName; divider?: boolean }) {
  return (
    <View style={{ flex: 1, minWidth: 0, gap: 2, paddingLeft: divider ? 12 : 0, borderLeftWidth: divider ? 1 : 0, borderColor: colors.borderSubtle }}>
      <Row gap={6}>
        {icon && <Icon name={icon} size={14} color={colors.textSecondary} />}
        <Txt v="hudL" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ fontSize: 24, lineHeight: 28 }}>{value}</Txt>
      </Row>
      <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{label}</Txt>
    </View>
  );
}

/** The last ~5 weeks as a calendar: each day shaded by the share of its habits done. */
function MonthGrid({ s }: { s: S }) {
  const today = dateKey();
  const start = weekStart(addDays(today, -29));
  const n = Math.ceil((Math.round((fromKey(today).getTime() - fromKey(start).getTime()) / 86_400_000) + 1) / 7) * 7;
  const days = Array.from({ length: n }, (_, i) => addDays(start, i));
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row' }}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <Txt key={i} v="caption" color={colors.textTertiary} center style={{ flex: 1 }}>{d}</Txt>)}
      </View>
      {Array.from({ length: n / 7 }, (_, r) => (
        <View key={r} style={{ flexDirection: 'row', gap: 6 }}>
          {days.slice(r * 7, r * 7 + 7).map((d) => {
            const future = d > today;
            const st = dayStats(s, d);
            const pct = st.planned ? Math.min(1, st.done / st.planned) : 0;
            const bg = future ? 'transparent' : st.planned === 0 ? 'rgba(255,255,255,0.04)' : pct >= 1 ? colors.accent : pct > 0 ? tint('#FFFFFF', 0.15 + pct * 0.45) : tint(colors.danger, 0.18);
            return (
              <View key={d} accessibilityLabel={`${d}: ${st.planned ? `${Math.min(st.done, st.planned)} of ${st.planned} done` : 'nothing scheduled'}`}
                style={{ flex: 1, aspectRatio: 1, borderRadius: 8, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', borderWidth: d === today ? 1.5 : 0, borderColor: colors.accent }}>
                <Txt v="caption" allowFontScaling={false} color={pct >= 1 && !future ? colors.textOnAccent : future ? colors.textTertiary : colors.textSecondary} style={{ fontSize: 10 }}>{fromKey(d).getDate()}</Txt>
              </View>
            );
          })}
        </View>
      ))}
      <Row gap={12} style={{ flexWrap: 'wrap' }}>
        {[[colors.accent, 'All done'], [tint('#FFFFFF', 0.4), 'Some done'], [tint(colors.danger, 0.18), 'None done'], ['rgba(255,255,255,0.04)', 'Rest']].map(([c, l]) => (
          <Row key={l} gap={5}><View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: c }} /><Txt v="caption" color={colors.textTertiary}>{l}</Txt></Row>
        ))}
      </Row>
    </View>
  );
}
