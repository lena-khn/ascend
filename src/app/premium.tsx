import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Button, Card, Emblem, Orb, Row, Screen, tap, TopBar, Txt } from '@/components/ui';
import { addDays, dateKey, prettyDate } from '@/lib/dates';
import { TEST_PURCHASES } from '@/lib/flags';
import { useApp } from '@/store/app';
import { colors, glow, radius } from '@/theme';

const PRICES = { monthly: 9.99, annual: 79.99 } as const;
const SAVING = Math.round((1 - PRICES.annual / (PRICES.monthly * 12)) * 100); // 33%

const FEATURES = {
  coach: { title: 'AI personal coach', body: 'Ask anything, and it rewrites your plan when life changes: exams, injuries, travel, missed weeks.', help: 'Saves you planning time and keeps your routine realistic.' },
  programs: { title: 'Training programs', body: 'Structured 4–12 week programs for each hero path, with progression and rest built in.', help: 'Clear next steps instead of guessing.' },
  limits: { title: 'Unlimited habits and goals', body: 'Free includes 5 habits and 3 active goals — plenty to build a solid routine. Premium removes the limits.', help: 'Useful once your first habits are automatic and you want to grow.' },
  insights: { title: 'Deep insights', body: 'Monthly reports, best times of day, what predicts your missed days.', help: 'Understand what actually works for you.' },
} as const;

const COMPARE: [string, string, string][] = [
  ['Goals, habits, routines', '5 habits · 3 goals', 'Unlimited'],
  ['Daily planner & tasks', '✓', '✓'],
  ['XP, levels, ranks', '✓', '✓'],
  ['Guilds, servers and rankings', '✓', '✓'],
  ['Challenges & Winter Arc', 'Public ones', '+ Custom & exclusive'],
  ['Progress reports', 'Weekly', 'Weekly, monthly, insights'],
  ['Coach', 'Preview', 'Full AI coach'],
  ['Training programs', '—', '✓'],
  ['Premium rooms', '—', '✓'],
  ['Themes & profile extras', 'Basic', 'All'],
];

export default function Premium() {
  const { feature } = useLocalSearchParams<{ feature?: keyof typeof FEATURES }>();
  const s = useApp();
  const [plan, setPlan] = useState<'annual' | 'monthly'>('annual');
  const [confirmed, setConfirmed] = useState(false);
  const f = feature ? FEATURES[feature] : null;

  if (confirmed) {
    return (
      <Screen orbs={<Orb size={480} color="#FFFFFF" opacity={0.95} style={{ left: -40, top: 80 }} />} footer={<Button label="Start using Premium" onPress={() => router.replace('/')} />}>
        <View style={{ alignItems: 'center', gap: 14, paddingTop: 120 }}>
          <Emblem size={64} />
          <Txt v="hudS" color={colors.accentLight}>PAYMENT CONFIRMED</Txt>
          <Txt v="displayM" center>Welcome to Premium</Txt>
          <Txt v="bodyM" color={colors.textSecondary} center>{plan === 'annual' ? `$${PRICES.annual} billed yearly` : `$${PRICES.monthly} billed monthly`}. Renews {prettyDate(addDays(dateKey(), plan === 'annual' ? 365 : 30))}. Cancel any time in Profile → Subscription; you keep Premium until then.</Txt>
          <Txt v="caption" color={colors.textTertiary} center>Development build: test purchase, no money charged.</Txt>
        </View>
      </Screen>
    );
  }

  return (
    <Screen
      orbs={<Orb size={480} color="#FFFFFF" opacity={0.95} style={{ left: -80, top: -160 }} />}
      footer={TEST_PURCHASES
        ? <><Button label={`Continue · ${plan === 'annual' ? `$${PRICES.annual}/year` : `$${PRICES.monthly}/month`}`} onPress={() => { s.setPremium(plan); setConfirmed(true); }} /><Button label="Not now" kind="ghost" onPress={() => router.back()} /></>
        : <><Button label="Premium is coming soon" disabled /><Button label="Back" kind="ghost" onPress={() => router.back()} /></>}>
      <TopBar title="" />
      {f ? (
        <View style={{ gap: 8 }}>
          <Txt v="hudS" color={colors.accentLight}>PREMIUM FEATURE</Txt>
          <Txt v="displayM">{f.title}</Txt>
          <Txt v="bodyM" color={colors.textSecondary}>{f.body}</Txt>
          <Txt v="bodyM" color={colors.textSecondary}>{f.help}</Txt>
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          <Txt v="hudS" color={colors.accentLight}>ASCEND PREMIUM</Txt>
          <Txt v="displayM">Unlock your next level.</Txt>
          <Txt v="bodyM" color={colors.textSecondary}>Free helps you start becoming better. Premium helps you build your full potential.</Txt>
        </View>
      )}

      <Row gap={10}>
        {(['annual', 'monthly'] as const).map((p) => {
          const on = plan === p;
          return (
            <Pressable key={p} onPress={() => { tap(); setPlan(p); }} accessibilityRole="radio" accessibilityState={{ checked: on }}
              style={[{ flex: 1, padding: 16, gap: 6, borderRadius: radius.lg, borderWidth: on ? 1.5 : 1, borderColor: on ? colors.accent : colors.borderStrong, backgroundColor: on ? colors.accentSoft : colors.bgSurface }, on && glow]}>
              <Txt v="hudS" color={on ? colors.accentLight : colors.textTertiary}>{p === 'annual' ? `YEARLY · SAVE ${SAVING}%` : 'MONTHLY'}</Txt>
              <Txt v="hudL">${p === 'annual' ? PRICES.annual : PRICES.monthly}</Txt>
              <Txt v="bodyS" color={colors.textSecondary}>{p === 'annual' ? `$${(PRICES.annual / 12).toFixed(2)}/month` : 'Cancel any time'}</Txt>
            </Pressable>
          );
        })}
      </Row>

      <Card style={{ gap: 0, padding: 0, overflow: 'hidden' }}>
        <Row style={{ padding: 14, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle }}>
          <Txt v="hudS" color={colors.textTertiary} style={{ flex: 1.4 }}>FEATURE</Txt>
          <Txt v="hudS" color={colors.textTertiary} style={{ flex: 1 }}>FREE</Txt>
          <Txt v="hudS" color={colors.accentLight} style={{ flex: 1 }}>PREMIUM</Txt>
        </Row>
        {COMPARE.map(([k, a, b]) => (
          <Row key={k} style={{ paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle }}>
            <Txt v="bodyS" style={{ flex: 1.4 }}>{k}</Txt>
            <Txt v="bodyS" color={colors.textSecondary} style={{ flex: 1 }}>{a}</Txt>
            <Txt v="bodyS" style={{ flex: 1 }}>{b}</Txt>
          </Row>
        ))}
      </Card>
      <Card style={{ gap: 6 }}>
        <Row gap={8}><Icon name="shield" size={16} color={colors.textSecondary} /><Txt v="headingS">Fair by design</Txt></Row>
        <Txt v="bodyS" color={colors.textSecondary}>Premium never sells XP, ranks or leaderboard spots. Health and safety guidance stays free for everyone.</Txt>
      </Card>
      <Txt v="caption" color={colors.textTertiary} center>Auto-renews until cancelled. Manage or cancel in your app store account or Profile → Subscription. Prices may vary by country.</Txt>
    </Screen>
  );
}
