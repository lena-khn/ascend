import { View } from 'react-native';

import { LeagueBadge } from '@/components/social';
import { Card, Row, Screen, TopBar, Txt } from '@/components/ui';
import { LEAGUES } from '@/lib/social';
import { colors } from '@/theme';

/** How leagues work: emblems, promotion and drop zones, season rewards. */
export default function Leagues() {
  return (
    <Screen>
      <TopBar title="Leagues" />
      <Card style={{ gap: 6 }}>
        <Txt v="headingS">How seasons work</Txt>
        <Txt v="bodyS" color={colors.textSecondary}>Each month is a season. You compete only with players in your league, so beginners face beginners. At the end of a season the top 20% move up a league and the bottom 20% move down (in leagues of 5+ players). Dropping is never a punishment — it just means a fairer fight next month.</Txt>
      </Card>
      <View style={{ gap: 8 }}>
        {[...LEAGUES].reverse().map((l) => (
          <Card key={l.id} style={{ paddingVertical: 12 }}>
            <Row>
              <LeagueBadge id={l.id} size={34} />
              <View style={{ flex: 1 }}>
                <Txt v="headingS" color={l.color}>{l.name}</Txt>
                <Txt v="bodyS" color={colors.textTertiary}>Placed from {l.min.toLocaleString('en-US')} lifetime XP · emblem shows on your card</Txt>
              </View>
            </Row>
          </Card>
        ))}
      </View>
      <Txt v="caption" color={colors.textTertiary} center>First-time placement uses your lifetime XP. XP and leagues can never be bought.</Txt>
    </Screen>
  );
}
