import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Row, tap, Txt } from '@/components/ui';
import { deepInsights } from '@/lib/insights';
import { useUpsell } from '@/lib/upsell';
import { useApp } from '@/store/app';
import { colors, radius, tint } from '@/theme';

const SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/**
 * Premium Insights on the Streaks overview. Premium: the full analysis of the player's own record.
 * Free: a small, dismissible card that says exactly what the analysis contains. It never hides any of
 * the Free statistics above it.
 */
export function PremiumInsights() {
  const s = useApp();
  const premium = !!s.profile.premium;
  const upsell = useUpsell('insights', 21);
  const x = useMemo(() => deepInsights(s), [s.habits, s.completions, s.paused, s.skipped, s.recovered]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!premium) {
    if (!upsell.visible) return null;
    // One quiet line of offer under the Free statistics: what it is, and a text link. No chart teaser.
    return (
      <View style={{ gap: 6, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderStrong }}>
        <Row between>
          <Txt v="hudS" color={colors.steel}>PREMIUM INSIGHTS</Txt>
          <Pressable onPress={() => { tap(); upsell.dismiss(); }} hitSlop={12} accessibilityRole="button" accessibilityLabel="Hide this suggestion">
            <Icon name="x" size={14} color={colors.textTertiary} />
          </Pressable>
        </Row>
        <Txt v="headingS">Find the pattern behind your missed days</Txt>
        <Txt v="bodyS" color={colors.textSecondary}>Your strongest and weakest weekday, a 12-week trend and the habit that’s slipping.</Txt>
        <Pressable onPress={() => { tap(); router.push({ pathname: '/premium', params: { feature: 'insights', source: 'insights' } } as never); }} hitSlop={8} accessibilityRole="link"
          style={{ alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center' }}>
          <Row gap={6}><Txt v="bodyMStrong">See Premium Insights</Txt><Icon name="chevR" size={12} color={colors.textSecondary} /></Row>
        </Pressable>
      </View>
    );
  }

  if (!x.ready) {
    return (
      <Section icon="brain" title="Premium Insights">
        <Txt v="bodyS" color={colors.textSecondary}>Insights appear after about two weeks of scheduled habits. Keep checking in and they’ll fill in here.</Txt>
      </Section>
    );
  }

  const maxWd = Math.max(1, ...x.weekdays.map((v) => v ?? 0));
  const diff = x.last30 !== null && x.prev30 !== null ? x.last30 - x.prev30 : null;
  return (
    <Section icon="brain" title="Premium Insights">
      <View style={{ gap: 8 }}>
        <Txt v="bodyS" color={colors.textSecondary}>Completion by weekday · last 12 weeks</Txt>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 72 }} accessibilityLabel={x.weekdays.map((v, i) => `${SHORT[i]} ${v ?? 0}%`).join(', ')}>
          {x.weekdays.map((v, i) => {
            const top = x.best && i === ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].indexOf(x.best.day);
            return (
              <View key={i} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
                <View style={{ width: '100%', height: Math.max(3, 52 * ((v ?? 0) / maxWd)), borderRadius: 4, backgroundColor: top ? colors.steel : colors.bgRaised }} />
                <Txt v="caption" color={top ? colors.textPrimary : colors.textTertiary}>{SHORT[i]}</Txt>
              </View>
            );
          })}
        </View>
      </View>
      <View style={{ gap: 10 }}>
        {x.best && <Fact icon="trophy" text={`${x.best.day} is your strongest day (${x.best.pct}%).`} />}
        {x.weakest && <Fact icon="calendar" text={`${x.weakest.day} is your hardest (${x.weakest.pct}%). Plan a lighter load or an earlier reminder that day.`} />}
        {diff !== null && <Fact icon="chart" text={diff === 0 ? `Last 30 days: ${x.last30}%, the same as the 30 before.` : `Last 30 days: ${x.last30}%, ${diff > 0 ? 'up' : 'down'} ${Math.abs(diff)} points on the 30 before.`} />}
        {x.strongest && <Fact icon="flame" text={`Most reliable habit: ${x.strongest.title} (${x.strongest.pct}%).`} />}
        {x.slipping && <Fact icon="refresh" text={`Needs attention: ${x.slipping.title} (${x.slipping.pct}% in 30 days).`} />}
      </View>
      <View style={{ gap: 6 }}>
        <Txt v="bodyS" color={colors.textSecondary}>Weekly completion · 12 weeks</Txt>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 40 }}>
          {x.weeks.map((v, i) => <View key={i} style={{ flex: 1, height: Math.max(2, 40 * ((v ?? 0) / 100)), borderRadius: 3, backgroundColor: i === x.weeks.length - 1 ? colors.steel : tint(colors.steel, 0.3) }} />)}
        </View>
      </View>
    </Section>
  );
}

function Section({ icon, title, children }: { icon: IconName; title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 14, padding: 16, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
      <Row gap={10}><Icon name={icon} size={16} color={colors.steel} /><Txt v="headingS">{title}</Txt></Row>
      {children}
    </View>
  );
}

function Fact({ icon, text }: { icon: IconName; text: string }) {
  return <Row gap={10} style={{ alignItems: 'flex-start' }}><Icon name={icon} size={14} color={colors.textTertiary} /><Txt v="bodyS" style={{ flex: 1 }}>{text}</Txt></Row>;
}
