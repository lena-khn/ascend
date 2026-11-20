import { router } from 'expo-router';
import { View } from 'react-native';

import { Icon } from '@/components/icon';
import { ProgressBar } from '@/components/rpg';
import { Card, Row, Screen, TopBar, Txt } from '@/components/ui';
import { communityAccess } from '@/lib/xp';
import { totalXp, useApp } from '@/store/app';
import { colors, tint } from '@/theme';

export default function Communities() {
  const s = useApp();
  const total = totalXp(s);
  const list = communityAccess(total);
  return (
    <Screen>
      <TopBar title="Communities" />
      <Txt v="bodyM" color={colors.textSecondary}>Each rank opens a new space. Earlier spaces stay open forever, and everyone always has Beginner Camp.</Txt>
      <View style={{ gap: 10 }}>
        {list.map((c) => (
          <Card key={c.id} onPress={() => router.push(`/community/${c.id}`)} accent={c.unlocked ? c.color : undefined} style={!c.unlocked ? { opacity: 0.85 } : undefined}>
            <Row>
              <View style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: tint(c.color, 0.18) }}>
                <Icon name={c.unlocked ? 'users' : 'lock'} size={20} color={c.color} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Txt v="headingS">{c.name}</Txt>
                <Txt v="bodyS" color={colors.textTertiary}>{c.unlocked ? `${c.members.toLocaleString('en-US')} members · open` : `${c.rank} rank · ${c.min.toLocaleString('en-US')} XP`}</Txt>
              </View>
              <Icon name="chevR" size={18} color={colors.textTertiary} />
            </Row>
            {!c.unlocked && (
              <>
                <ProgressBar progress={c.progress} height={6} color={c.color} />
                <Txt v="bodyS" color={colors.textSecondary}>{(c.min - total).toLocaleString('en-US')} XP to unlock</Txt>
              </>
            )}
          </Card>
        ))}
      </View>
      <Card style={{ gap: 6 }}>
        <Txt v="headingS">Premium rooms</Txt>
        <Txt v="bodyS" color={colors.textSecondary}>Premium adds expert-led program rooms. Ranks and rank communities can only be earned, never bought.</Txt>
      </Card>
    </Screen>
  );
}
