import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { ProgressBar } from '@/components/rpg';
import { Chip, Eyebrow, Row, Screen, tap, Txt } from '@/components/ui';
import { WeekBars } from '@/components/week-bars';
import { ACHIEVEMENTS } from '@/data/content';
import { addDays, dateKey, fromKey, lastDays } from '@/lib/dates';
import { isArchived, rateOf, streakOf, weekStart } from '@/lib/habits';
import { planDoneThisWeek, planWeek } from '@/lib/plan-setup';
import { dayStats, streak, totalXp, useApp } from '@/store/app';
import { colors, tint } from '@/theme';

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
 * Progress: how consistent you are. One hero number for the week or month, streaks, each habit,
 * then everything deeper in one list. (Today lives on Home; level and rank on Home and Character.)
 */
export default function Progress() {
  const s = useApp();
  const [period, setPeriod] = useState<Period>('week');
  const today = dateKey();
  const cur = streak(s);
  const best = Math.max(s.bestStreak, cur);

  const days = period === 'week' ? lastDays(7) : lastDays(30);
  const prevDays = period === 'week' ? lastDays(7, addDays(today, -7)) : lastDays(30, addDays(today, -30));
  const now = summary(s, days);
  const before = summary(s, prevDays);
  const diff = now.pct - before.pct;

  const habits = s.habits.filter((h) => !isArchived(h)).map((h) => ({ h, rate: rateOf(h, s, period === 'week' ? 7 : 30, today), k: streakOf(h, s, today) }))
    .sort((a, b) => b.rate.pct - a.rate.pct);
  const goals = s.goals.filter((g) => !g.completedAt);
  const got = ACHIEVEMENTS.filter((a) => s.achievements[a.id]).sort((a, b) => s.achievements[b.id] - s.achievements[a.id]);

  const links: { icon: IconName; label: string; value?: string; href: string }[] = [
    { icon: 'target', label: 'Goals', value: goals.length ? `${goals.length} active` : 'None yet', href: '/journey?s=goals' },
    { icon: 'star', label: 'Achievements', value: `${got.length} of ${ACHIEVEMENTS.length}`, href: '/achievements' },
    { icon: 'calendar', label: 'Streaks & year calendar', href: '/stats' },
    { icon: 'clock', label: 'Completion history', href: '/history' },
    { icon: 'bolt', label: 'XP history', value: `${totalXp(s).toLocaleString('en-US')} XP`, href: '/xp' },
    { icon: 'brain', label: 'Skills', href: '/tree' },
    { icon: 'note', label: 'Daily report', href: '/report' },
  ];

  return (
    <Screen tabs>
      <Row between gap={8}>
        <Txt v="displayM">Progress</Txt>
        <Row gap={6}>
          <Chip label="Week" selected={period === 'week'} onPress={() => setPeriod('week')} />
          <Chip label="30 days" selected={period === 'month'} onPress={() => setPeriod('month')} />
        </Row>
      </Row>

      {/* The one number this screen is about: how consistent you were. No frame around it. */}
      <View style={{ gap: 14, paddingTop: 6 }}>
        <View style={{ gap: 4 }}>
          <Eyebrow text={period === 'week' ? 'Consistency · last 7 days' : 'Consistency · last 30 days'} />
          <Row gap={12} style={{ alignItems: 'baseline' }}>
            <Txt v="hudXL" style={{ fontSize: 64, lineHeight: 68, letterSpacing: -2.5 }}>{now.pct}<Txt v="hudL" color={colors.textSecondary}>%</Txt></Txt>
            {before.planned > 0 && now.planned > 0 && diff !== 0 && (
              <Txt v="bodyS" color={diff > 0 ? colors.steel : colors.textTertiary}>{diff > 0 ? `+${diff}` : `−${-diff}`} pts vs previous {period === 'week' ? 'week' : '30 days'}</Txt>
            )}
          </Row>
          <Txt v="bodyS" color={colors.textSecondary}>{now.planned ? `${now.done} of ${now.planned} scheduled habits done · ${now.full} full day${now.full === 1 ? '' : 's'}` : 'Nothing was scheduled in this period.'}</Txt>
        </View>
        {period === 'week' ? <WeekBars days={7} bare /> : <MonthGrid s={s} />}
        <Row gap={0} style={{ alignItems: 'stretch', borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong, paddingTop: 14 }}>
          <Stat value={`${now.checkIns}`} label="habits done" />
          <Stat value={`${now.missions}`} label="missions done" />
          <Stat value={now.xp.toLocaleString('en-US')} label="XP earned" />
        </Row>
      </View>

      {/* My plan: this week's missions against the plan's weekly target */}
      {s.plan && (() => {
        const w = planWeek(s.plan, today);
        const done = planDoneThisWeek(s, today);
        const target = s.plan.weeklyTarget ?? 0;
        return (
          <Pressable accessibilityRole="button" onPress={() => { tap(); router.push('/your-plan' as never); }} style={({ pressed }) => ({ gap: 8, opacity: pressed ? 0.7 : 1 })}>
            <Row between>
              <Txt v="headingS" numberOfLines={1} style={{ flex: 1 }}>My plan{w ? ` · week ${w.week} of ${w.of}` : ''}</Txt>
              <Txt v="bodyS" color={colors.textSecondary}>{s.plan.status === 'paused' ? 'Paused' : target ? `${done} of ${target} this week` : `${done} this week`}</Txt>
            </Row>
            <ProgressBar progress={target ? Math.min(1, done / target) : 0} height={3} />
          </Pressable>
        );
      })()}

      {/* Streak: three numbers, the calendar one tap away */}
      <View style={{ gap: 12, marginTop: 8 }}>
        <SectionTitle title="Streak" action="Calendar" onPress={() => router.push('/stats' as never)} />
        <Row gap={0} style={{ alignItems: 'stretch' }}>
          <Stat icon="flame" value={`${cur}`} label={cur === 1 ? 'day now' : 'days now'} lit={cur > 0} />
          <Stat value={`${best}`} label="best ever" />
          <Stat value={`${s.freezeBank}`} label={s.freezeBank === 1 ? 'freeze saved' : 'freezes saved'} />
        </Row>
        <Txt v="caption" color={colors.textTertiary}>Rest days and paused days never break it. Every 7 days in a row earns a freeze.</Txt>
      </View>

      {/* Habit by habit */}
      {habits.length > 0 && (
        <View style={{ gap: 4, marginTop: 8 }}>
          <SectionTitle title="By habit" />
          {habits.map(({ h, rate, k }) => (
            <Pressable key={h.id} accessibilityRole="button" accessibilityLabel={`${h.title}: ${rate.pct}% done, ${k.count} ${k.unit} streak. Open history.`} onPress={() => { tap(); router.push(`/habit/${h.id}`); }}
              style={({ pressed }) => ({ gap: 8, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong, opacity: pressed ? 0.7 : 1 })}>
              <Row between gap={8}>
                <Txt v="bodyMStrong" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>{h.title}</Txt>
                {k.count > 0 && <Txt v="caption" color={colors.textTertiary}>{k.count}{k.unit === 'week' ? 'w' : 'd'} streak</Txt>}
                <Txt v="bodyMStrong" style={{ width: 44, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{rate.pct}%</Txt>
              </Row>
              <ProgressBar progress={rate.pct / 100} height={3} />
            </Pressable>
          ))}
        </View>
      )}

      {/* Everything deeper, in one list */}
      <View style={{ marginTop: 8 }}>
        <SectionTitle title="More" />
        {links.map((l) => (
          <Pressable key={l.href} accessibilityRole="button" accessibilityLabel={l.value ? `${l.label}, ${l.value}` : l.label} onPress={() => { tap(); router.push(l.href as never); }}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong, opacity: pressed ? 0.6 : 1 })}>
            <Icon name={l.icon} size={17} color={colors.textTertiary} />
            <Txt v="bodyM" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>{l.label}</Txt>
            {l.value && <Txt v="bodyS" color={colors.textTertiary} numberOfLines={1}>{l.value}</Txt>}
            <Icon name="chevR" size={14} color={colors.textTertiary} />
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}

function SectionTitle({ title, action, onPress }: { title: string; action?: string; onPress?: () => void }) {
  return (
    <Row between style={{ minHeight: 28 }}>
      <Txt v="hudS" color={colors.textSecondary} style={{ letterSpacing: 1.4 }}>{title.toUpperCase()}</Txt>
      {action && onPress && (
        <Pressable accessibilityRole="link" hitSlop={8} onPress={() => { tap(); onPress(); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <Txt v="bodyS" color={colors.textSecondary}>{action}</Txt><Icon name="chevR" size={13} color={colors.textTertiary} />
        </Pressable>
      )}
    </Row>
  );
}

function Stat({ value, label, icon, lit }: { value: string; label: string; icon?: IconName; lit?: boolean }) {
  return (
    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
      <Row gap={6}>
        {icon && <Icon name={icon} size={14} color={lit ? colors.steel : colors.textTertiary} filled={lit} />}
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
