import { router } from 'expo-router';
import { View } from 'react-native';

import { Icon } from '@/components/icon';
import { Button, Card, Row, Screen, TopBar, Txt } from '@/components/ui';
import { prettyDate } from '@/lib/dates';
import { FREEZE_EVERY, FREEZE_MAX, freezableDay } from '@/lib/habits';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

const ICE = '#9CD3F0';

/** Streak protection, explained plainly. No hidden rules, nothing to buy. */
export default function Freezes() {
  const s = useApp();
  const open = s.habits.filter((h) => !h.archivedAt).map((h) => ({ h, d: freezableDay(h, s) })).filter((x) => x.d);
  return (
    <Screen>
      <TopBar title="Streak protection" />
      <View style={{ alignItems: 'center', gap: 8, paddingVertical: 8 }}>
        <View style={{ width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(156,211,240,0.14)', borderWidth: 1, borderColor: ICE }}>
          <Icon name="snow" size={40} color={ICE} />
        </View>
        <Txt v="hudXL">{s.freezeBank}<Txt v="hudM" color={colors.textTertiary}> / {FREEZE_MAX}</Txt></Txt>
        <Txt v="bodyM" color={colors.textSecondary}>streak freezes ready</Txt>
      </View>

      {open.map(({ h, d }) => (
        <Card key={h.id} accent={ICE}>
          <Txt v="bodyMStrong">{h.title}</Txt>
          <Txt v="bodyS" color={colors.textSecondary}>{prettyDate(d!)} was missed. A freeze keeps your streak alive.</Txt>
          {s.freezeBank > 0 ? <Button label="Use a freeze" kind="secondary" icon="snow" onPress={() => s.useFreeze(h.id, d!)} /> : <Button label="See habit" kind="ghost" onPress={() => router.push(`/habit/${h.id}`)} />}
        </Card>
      ))}

      <Card>
        <Txt v="headingS">How it works</Txt>
        {[
          ['flame', `Earn 1 freeze for every ${FREEZE_EVERY} days of streak on any habit. Hold up to ${FREEZE_MAX}.`],
          ['snow', 'Use one on a missed scheduled day from the last 3 days. Your streak stays alive (it doesn’t grow that day).'],
          ['calendar', 'Rest days, skipped days and paused habits never break a streak, so you don’t need a freeze for them.'],
          ['trophy', 'If a streak does reset, your best-ever streak, records and achievements stay forever.'],
        ].map(([icon, text]) => (
          <Row key={text} gap={10} style={{ alignItems: 'flex-start' }}>
            <Icon name={icon as 'flame'} size={16} color={colors.accentLight} />
            <Txt v="bodyS" color={colors.textSecondary} style={{ flex: 1 }}>{text}</Txt>
          </Row>
        ))}
      </Card>
      <Card>
        <Txt v="headingS">Need a longer break?</Txt>
        <Txt v="bodyS" color={colors.textSecondary}>Pause a single habit from its edit screen, or pause everything for illness or travel. Paused days never count as missed.</Txt>
        <Button label="Pause everything" kind="secondary" icon="pause" onPress={() => router.push('/pause')} />
      </Card>
      {s.habits.length > 0 && open.length === 0 && (
        <Txt v="caption" color={colors.textTertiary} center>Nothing to protect right now. You’re on track.</Txt>
      )}
    </Screen>
  );
}
