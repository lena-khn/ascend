import { LinearGradient } from 'expo-linear-gradient';
import { View } from 'react-native';

import { Button, Emblem, Screen, TopBar, Txt } from '@/components/ui';
import { CHALLENGES } from '@/data/content';
import { addDays, prettyDate } from '@/lib/dates';
import { consistency, useApp } from '@/store/app';
import { colors, radius } from '@/theme';

export default function Certificate() {
  const s = useApp();
  const arc = s.arc;
  const def = CHALLENGES.find((c) => c.id === arc?.challengeId);
  return (
    <Screen footer={<Button label="Share certificate" icon="share" kind="secondary" />}>
      <TopBar title="Certificate" />
      <LinearGradient colors={[colors.bgSurface, colors.goldSoft]} style={{ borderRadius: radius.xxl, padding: 28, gap: 14, alignItems: 'center', borderWidth: 1, borderColor: colors.accent }}>
        <Emblem size={56} />
        <Txt v="hudS" color={colors.accentLight}>SEASON COMPLETE</Txt>
        <Txt v="displayL" center>{def?.name ?? 'Your arc'}</Txt>
        <Txt v="bodyL" center>{s.profile.name || 'You'} completed {arc?.days ?? 0} days</Txt>
        <Txt v="bodyS" color={colors.textSecondary} center>{arc ? `${prettyDate(arc.startDate)} – ${prettyDate(addDays(arc.startDate, arc.days - 1))}` : ''}</Txt>
        <View style={{ flexDirection: 'row', gap: 24, marginTop: 8 }}>
          <View style={{ alignItems: 'center' }}><Txt v="hudL">{s.checkIns.length}</Txt><Txt v="caption" color={colors.textTertiary}>CHECK-INS</Txt></View>
          <View style={{ alignItems: 'center' }}><Txt v="hudL">{consistency(s)}</Txt><Txt v="caption" color={colors.textTertiary}>CONSISTENCY</Txt></View>
          <View style={{ alignItems: 'center' }}><Txt v="hudL">{arc?.rules.length ?? 0}</Txt><Txt v="caption" color={colors.textTertiary}>RULES KEPT</Txt></View>
        </View>
        <Txt v="bodyS" color={colors.textSecondary} center>One day at a time. One level at a time. This was your arc.</Txt>
      </LinearGradient>
    </Screen>
  );
}
