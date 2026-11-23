import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Card, Txt } from '@/components/ui';
import { journeyMetrics, type JourneyMetrics } from '@/lib/journey-metrics';
import { colors } from '@/theme';

/**
 * A one-tap prompt for details that were not asked in onboarding (training setup, spiritual
 * practice). Shown once, where it matters, until the person answers or skips.
 */
export function AskLater({ done, title, sub, icon, href }: { done: keyof JourneyMetrics; title: string; sub: string; icon: IconName; href: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => { journeyMetrics().then((m) => setShow(!m[done])); }, [done]);
  if (!show) return null;
  return (
    <Card accent={colors.accent} onPress={() => router.push(href as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={20} color={colors.accentLight} /></View>
      <View style={{ flex: 1 }}><Txt v="bodyMStrong">{title}</Txt><Txt v="caption" color={colors.textTertiary}>{sub}</Txt></View>
      <Icon name="chevR" size={16} color={colors.textTertiary} />
    </Card>
  );
}
