import { View } from 'react-native';

import { Icon } from '@/components/icon';
import { Row, Txt } from '@/components/ui';
import { dateKey, dayShort, lastDays } from '@/lib/dates';
import { dayStats, useApp } from '@/store/app';
import { colors, radius, tint } from '@/theme';

/**
 * Seven bars: share of planned habits done each day. Full days are white with a check, partial
 * days a softer grey, recovered days light; empty days show only the track. A header sums the week.
 */
export function WeekBars({ days = 7, height = 72 }: { days?: number; height?: number }) {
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
      <Row between gap={8}>
        <Txt v="headingS" numberOfLines={1} style={{ flexShrink: 1 }}>This week</Txt>
        <Txt v="caption" color={colors.textSecondary} numberOfLines={1}>{planned ? `${done}/${planned} done · ${full} full day${full === 1 ? '' : 's'}` : 'Nothing scheduled'}</Txt>
      </Row>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 6 }}>
        {list.map(({ d, st }) => {
          const pct = st.planned ? Math.min(1, st.done / st.planned) : 0;
          const isToday = d === today;
          const isFull = st.planned > 0 && pct >= 1;
          const fill = st.recovered ? tint(colors.steel, 0.55) : isFull ? colors.steel : tint(colors.steel, isToday ? 0.55 : 0.3);
          return (
            <View key={d} style={{ flex: 1, alignItems: 'center', gap: 6 }} accessibilityLabel={`${dayShort(d)}: ${st.done} of ${st.planned} done`}>
              <View style={{ width: '100%', maxWidth: 28, height, borderRadius: radius.sm, backgroundColor: colors.bgRaised, justifyContent: 'flex-end', overflow: 'hidden', borderWidth: isToday ? 1 : 0, borderColor: tint('#FFFFFF', 0.35) }}>
                {pct > 0 && <View style={{ height: `${Math.max(pct * 100, 8)}%`, backgroundColor: fill, borderRadius: radius.sm, alignItems: 'center', paddingTop: 4 }}>
                  {isFull && pct * height >= 18 && <Icon name="check" size={11} color={colors.textOnAccent} strokeWidth={3} />}
                </View>}
              </View>
              <Txt v="caption" allowFontScaling={false} color={isToday ? colors.textPrimary : colors.textTertiary} style={{ fontWeight: isToday ? '700' : '500' }}>{dayShort(d).slice(0, 1)}</Txt>
            </View>
          );
        })}
      </View>
    </View>
  );
}
