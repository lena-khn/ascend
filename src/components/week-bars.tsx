import { View } from 'react-native';

import { Row, Txt } from '@/components/ui';
import { dateKey, dayShort, lastDays } from '@/lib/dates';
import { dayStats, useApp } from '@/store/app';
import { colors, tint } from '@/theme';

/**
 * Seven bars: share of planned habits done each day. Full days are solid steel, partial
 * days a softer steel, recovered days light; empty days show only the track. A header sums the week.
 */
export function WeekBars({ days = 7, height = 64, bare }: { days?: number; height?: number; /** No header: the screen already states the totals. */ bare?: boolean }) {
  const habits = useApp((s) => s.habits);
  const completions = useApp((s) => s.completions);
  const recovered = useApp((s) => s.recovered);
  const today = dateKey();
  const list = lastDays(days).map((d) => ({ d, st: dayStats({ habits, completions, recovered }, d) }));
  const planned = list.reduce((a, x) => a + x.st.planned, 0);
  const done = list.reduce((a, x) => a + Math.min(x.st.done, x.st.planned), 0);
  const full = list.filter((x) => x.st.planned > 0 && x.st.done >= x.st.planned).length;
  return (
    <View style={{ gap: 14 }}>
      {!bare && <Row between gap={8}>
        <Txt v="headingS" numberOfLines={1} style={{ flexShrink: 1 }}>This week</Txt>
        <Txt v="caption" color={colors.textSecondary} numberOfLines={1}>{planned ? `${done}/${planned} done · ${full} full day${full === 1 ? '' : 's'}` : 'Nothing scheduled'}</Txt>
      </Row>}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 6 }}>
        {list.map(({ d, st }) => {
          const pct = st.planned ? Math.min(1, st.done / st.planned) : 0;
          const isToday = d === today;
          const isFull = st.planned > 0 && pct >= 1;
          const fill = st.recovered ? tint(colors.steel, 0.55) : isFull ? colors.steel : tint(colors.steel, isToday ? 0.55 : 0.3);
          return (
            <View key={d} style={{ flex: 1, alignItems: 'center', gap: 6 }} accessibilityLabel={`${dayShort(d)}: ${st.done} of ${st.planned} done`}>
              {/* Slim rails, not blocks: the accent marks progress without becoming a large fill. */}
              <View style={{ width: 8, height, borderRadius: 4, backgroundColor: colors.bgRaised, justifyContent: 'flex-end', overflow: 'hidden' }}>
                {pct > 0 && <View style={{ height: `${Math.max(pct * 100, 8)}%`, backgroundColor: fill, borderRadius: 4 }} />}
              </View>
              <Txt v="caption" allowFontScaling={false} color={isToday ? colors.textPrimary : colors.textTertiary} style={{ fontWeight: isToday ? '700' : '500' }}>{dayShort(d).slice(0, 1)}</Txt>
            </View>
          );
        })}
      </View>
    </View>
  );
}
