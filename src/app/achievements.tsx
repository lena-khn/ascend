import { View } from 'react-native';

import { AchievementBadge } from '@/components/rpg';
import { StarterMarks } from '@/components/starter';
import { Card, Row, Screen, TopBar, Txt } from '@/components/ui';
import { ACHIEVEMENTS } from '@/data/content';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

export default function Achievements() {
  const unlocked = useApp((s) => s.achievements);
  const count = Object.keys(unlocked).length;
  return (
    <Screen>
      <TopBar title="Achievements" />
      <StarterMarks />
      <Card>
        <Row between><Txt v="headingS">Collection</Txt><Txt v="hudM">{count} / {ACHIEVEMENTS.length}</Txt></Row>
        <Txt v="bodyS" color={colors.textSecondary}>Every badge here is for something you did in real life. Locked ones show what to aim for next.</Txt>
      </Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>
        {ACHIEVEMENTS.map((a) => <AchievementBadge key={a.id} name={a.name} rarity={a.rarity} locked={!unlocked[a.id]} detail={a.detail} />)}
      </View>
    </Screen>
  );
}
