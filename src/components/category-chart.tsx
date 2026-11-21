import { useState } from 'react';
import { View } from 'react-native';

import { ProgressBar } from '@/components/rpg';
import { Chip, Row, Txt } from '@/components/ui';
import { STATS, type StatId } from '@/data/goals';
import { addDays, dayShort, lastDays } from '@/lib/dates';
import type { XpEvent } from '@/store/app';
import { colors, radius } from '@/theme';

/**
 * XP earned per category over time, from the real XP log. Week and month show days;
 * 90 days shows weeks. Below the chart: each category's share of the range.
 */
export function CategoryChart({ xp, range }: { xp: XpEvent[]; range: 7 | 30 | 90 }) {
  const [cat, setCat] = useState<StatId | 'all'>('all');
  const days = lastDays(range);
  const inCat = (e: XpEvent) => cat === 'all' || e.stat === cat;
  const byDay = new Map<string, number>();
  for (const e of xp) if (inCat(e) && e.amount > 0) byDay.set(e.date, (byDay.get(e.date) ?? 0) + e.amount);

  const buckets = range === 90
    ? Array.from({ length: 13 }, (_, i) => {
        const end = addDays(days[days.length - 1], -7 * (12 - i));
        const span = lastDays(7, end);
        return { key: end, label: i % 3 === 0 ? `${Number(end.slice(5, 7))}/${Number(end.slice(8))}` : '', value: span.reduce((a, d) => a + (byDay.get(d) ?? 0), 0) };
      })
    : days.map((d, i) => ({ key: d, label: range === 7 ? dayShort(d)[0] : i % 5 === 0 ? String(Number(d.slice(8))) : '', value: byDay.get(d) ?? 0 }));
  const max = Math.max(1, ...buckets.map((b) => b.value));
  const sum = buckets.reduce((a, b) => a + b.value, 0);

  const totals = STATS.map((st) => ({ ...st, value: xp.filter((e) => e.stat === st.id && e.amount > 0 && days.includes(e.date)).reduce((a, e) => a + e.amount, 0) }));
  const top = Math.max(1, ...totals.map((t) => t.value));

  return (
    <View style={{ gap: 12 }}>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        <Chip label="All" selected={cat === 'all'} onPress={() => setCat('all')} />
        {STATS.map((st) => <Chip key={st.id} label={st.name} selected={cat === st.id} onPress={() => setCat(st.id)} />)}
      </Row>
      <Row between><Txt v="hudS" color={colors.textSecondary}>{cat === 'all' ? 'ALL XP' : STATS.find((x) => x.id === cat)!.name.toUpperCase()} · {range === 90 ? 'PER WEEK' : 'PER DAY'}</Txt><Txt v="hudS" color={colors.accentLight}>{sum.toLocaleString('en-US')} XP</Txt></Row>
      <View accessibilityLabel={`${sum} XP in this range`} style={{ flexDirection: 'row', alignItems: 'flex-end', height: 120, gap: range === 30 ? 2 : 6 }}>
        {buckets.map((b) => (
          <View key={b.key} style={{ flex: 1, height: '100%', justifyContent: 'flex-end' }}>
            <View style={{ height: `${Math.max(b.value ? 4 : 1, (b.value / max) * 100)}%`, borderRadius: radius.sm, backgroundColor: b.value ? colors.accent : colors.bgRaised }} />
          </View>
        ))}
      </View>
      <Row gap={range === 30 ? 2 : 6}>
        {buckets.map((b) => <Txt key={b.key} v="caption" color={colors.textTertiary} center style={{ flex: 1 }} numberOfLines={1}>{b.label}</Txt>)}
      </Row>
      {sum === 0 && <Txt v="bodyS" color={colors.textTertiary}>No XP in this category yet. Complete a mission linked to it and it shows up here.</Txt>}
      <View style={{ gap: 8, marginTop: 4 }}>
        {totals.map((t) => (
          <View key={t.id} style={{ gap: 4 }}>
            <Row between><Txt v="bodyS">{t.name}</Txt><Txt v="hudS" color={colors.textSecondary}>{t.value.toLocaleString('en-US')}</Txt></Row>
            <ProgressBar progress={t.value / top} height={5} />
          </View>
        ))}
      </View>
    </View>
  );
}
