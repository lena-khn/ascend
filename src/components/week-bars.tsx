import { View } from 'react-native';

import { Txt } from '@/components/ui';
import { dateKey, dayShort, lastDays } from '@/lib/dates';
import { dayStats, useApp } from '@/store/app';
import { colors, radius } from '@/theme';

/** Seven small bars: share of planned habits done each day (recovered days shown full). */
export function WeekBars({ days = 7, height = 72 }: { days?: number; height?: number }) {
  const habits = useApp((s) => s.habits);
  const completions = useApp((s) => s.completions);
  const recovered = useApp((s) => s.recovered);
  const today = dateKey();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 6 }}>
      {lastDays(days).map((d) => {
        const st = dayStats({ habits, completions, recovered }, d);
        const pct = st.planned ? st.done / st.planned : 0;
        return (
          <View key={d} style={{ flex: 1, alignItems: 'center', gap: 6 }} accessibilityLabel={`${dayShort(d)}: ${st.done} of ${st.planned}`}>
            <View style={{ width: '100%', maxWidth: 28, height, borderRadius: radius.sm, backgroundColor: colors.bgRaised, justifyContent: 'flex-end', overflow: 'hidden' }}>
              <View style={{ height: `${Math.max(pct * 100, st.planned ? 4 : 0)}%`, backgroundColor: st.recovered ? colors.accentLight : d === today ? colors.accent : 'rgba(47,107,255,0.6)', borderRadius: radius.sm }} />
            </View>
            <Txt v="caption" color={d === today ? colors.textPrimary : colors.textTertiary}>{dayShort(d).slice(0, 1)}</Txt>
          </View>
        );
      })}
    </View>
  );
}
