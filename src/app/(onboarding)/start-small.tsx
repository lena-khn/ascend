import { router } from 'expo-router';
import { View } from 'react-native';

import { OnboardingStep } from '@/components/onboarding';
import { Icon } from '@/components/icon';
import { Card, IconTile, Row, Toggle, Txt } from '@/components/ui';
import { STARTER_HABITS } from '@/data/content';
import { useDraft } from '@/store/onboarding';
import { colors, pillarColors } from '@/theme';

export default function StartSmall() {
  const { habitPicks, set } = useDraft();
  const count = habitPicks.filter(Boolean).length;
  return (
    <OnboardingStep step={5} title="Start with 3 habits" subtitle="Small and specific beats big and vague. You can add more once these stick." cta={count ? 'Build my plan' : 'Pick at least one'} disabled={!count} onNext={() => router.push('/plan')}>
      <View style={{ gap: 10 }}>
        {STARTER_HABITS.map((h, i) => {
          const on = habitPicks[i];
          return (
            <Card key={h.title} accent={on ? pillarColors[h.pillar] : undefined}>
              <Row>
                <IconTile icon={h.icon} color={pillarColors[h.pillar]} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt v="bodyMStrong">{h.title}</Txt>
                  <Txt v="bodyS" color={colors.textTertiary}>{h.when}</Txt>
                </View>
                <Toggle label={h.title} value={on} onChange={(v) => {
                  if (v && count >= 3) return; // start small: 3 at most
                  set({ habitPicks: habitPicks.map((x, j) => (j === i ? v : x)) });
                }} />
              </Row>
              {on && (
                <Row gap={8} style={{ alignItems: 'flex-start', backgroundColor: colors.bgElevated, borderRadius: 12, padding: 10 }}>
                  <Icon name="sparkles" size={14} color={colors.accentLight} />
                  <Txt v="bodyS" color={colors.textSecondary} style={{ flex: 1 }}>{h.why}</Txt>
                </Row>
              )}
            </Card>
          );
        })}
      </View>
    </OnboardingStep>
  );
}
