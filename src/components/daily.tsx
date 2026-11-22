import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/icon';
import { promiseStatus } from '@/components/transformation';
import { Row, tap, Txt } from '@/components/ui';
import { addDays, dateKey, weekday } from '@/lib/dates';
import { weekStart } from '@/lib/habits';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

/** Which week is up for review today: this week on Sat/Sun, last week on Monday. Null otherwise. */
export function reviewWeek(today = dateKey()) {
  const wd = weekday(today);
  if (wd === 6 || wd === 0) return weekStart(today);
  if (wd === 1) return addDays(weekStart(today), -7);
  return null;
}

/** Priorities chosen in the most recent review that covers this week. */
export function currentPriorities(reviews: { week: string; priorities: string[] }[], today = dateKey()) {
  const thisWeek = weekStart(today);
  const r = [...reviews].filter((x) => x.week === addDays(thisWeek, -7) || (x.week === thisWeek && weekday(today) === 0)).sort((a, b) => b.week.localeCompare(a.week))[0];
  return r?.priorities.filter(Boolean) ?? [];
}

type Item = { key: string; title: string; meta?: string; href: string; done: boolean };

/**
 * "Today" on Home: a short, quiet list. Your promise day on the right, then only the things
 * that need you right now — check-in, review, renewal. Done items show a filled ring.
 */
export function DailyCard() {
  const s = useApp();
  const today = dateKey();
  const hour = new Date().getHours();
  const p = s.promises.at(-1);
  const st = promiseStatus(p);
  const d = s.daily[today] ?? {};
  const y = s.daily[addDays(today, -1)];
  const priorities = currentPriorities(s.reviews);
  const rw = reviewWeek();
  const reviewDue = !!rw && !s.reviews.some((r) => r.week === rw) && s.habits.length > 0;
  const evening = hour >= 17;
  const easy = (d.morning && d.morning.mood <= 1) || (y?.evening && y.evening.effort <= 2);

  const items: Item[] = [
    ...(!p ? [{ key: 'promise', title: 'Make a promise to your future self', meta: '2 min', href: '/promise', done: false }] : []),
    ...(st?.renew ? [{ key: 'renew', title: 'Renew your promise', href: '/promise', done: false }] : []),
    ...(!evening || d.morning ? [{ key: 'morning', title: d.morning ? `Main mission: ${d.morning.mission}` : 'Morning check-in', meta: d.morning ? undefined : '20 sec', href: '/daily-checkin?when=morning', done: !!d.morning }] : []),
    ...(evening || d.evening ? [{ key: 'evening', title: 'Evening check-in', meta: d.evening ? undefined : '30 sec', href: '/daily-checkin?when=evening', done: !!d.evening }] : []),
    ...(reviewDue ? [{ key: 'review', title: 'Weekly review', meta: 'Ready', href: `/review?week=${rw}`, done: false }] : []),
  ];
  // Once the evening check-in is in, the morning row has done its job.
  const shown = d.evening ? items.filter((x) => x.key !== 'morning') : items;
  const note = easy ? 'Go easy today. The short version of each habit still counts.'
    : !d.evening && y?.evening?.improve ? `Yesterday you said: ${y.evening.improve}` : null;

  return (
    <View style={{ gap: 2 }}>
      <Row between style={{ marginBottom: 6 }}>
        <Txt v="headingM">Today</Txt>
        {p && st && (
          <Pressable hitSlop={8} onPress={() => { tap(); router.push('/transformation' as never); }} accessibilityRole="button" accessibilityLabel="Open My Transformation">
            <Txt v="bodyS" color={colors.textSecondary}>{st.started ? `Day ${st.day} of ${st.total}` : 'Promise starts soon'}</Txt>
          </Pressable>
        )}
      </Row>

      <View style={{ borderTopWidth: 1, borderColor: colors.borderSubtle }}>
        {shown.map((it) => (
          <Pressable key={it.key} accessibilityRole="button" accessibilityLabel={it.title} onPress={() => { tap(); router.push(it.href as never); }}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderColor: colors.borderSubtle, opacity: pressed ? 0.6 : 1 })}>
            <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: it.done ? colors.textSecondary : colors.textPrimary, backgroundColor: it.done ? colors.textSecondary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              {it.done && <Icon name="check" size={11} color={colors.bgBase} strokeWidth={3} />}
            </View>
            <Txt v="bodyM" color={it.done ? colors.textSecondary : colors.textPrimary} numberOfLines={1} style={{ flex: 1 }}>{it.title}</Txt>
            {it.meta && <Txt v="bodyS" color={colors.textTertiary}>{it.meta}</Txt>}
            <Icon name="chevR" size={14} color={colors.textTertiary} />
          </Pressable>
        ))}
      </View>

      {priorities.length > 0 && <Txt v="bodyS" color={colors.textSecondary} style={{ marginTop: 10 }}>This week: {priorities.join(' · ')}</Txt>}
      {note && <Txt v="bodyS" color={colors.textTertiary} style={{ marginTop: priorities.length ? 2 : 10 }}>{note}</Txt>}
    </View>
  );
}
