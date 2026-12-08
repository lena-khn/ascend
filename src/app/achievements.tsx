import { View } from 'react-native';

import { CharacterBanner } from '@/components/player-portrait';
import { AchievementBadge, ProgressBar } from '@/components/rpg';
import { StarterMarks } from '@/components/starter';
import { Eyebrow, Row, Screen, TopBar, Txt } from '@/components/ui';
import { ACHIEVEMENTS } from '@/data/content';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

export default function Achievements() {
  const unlocked = useApp((s) => s.achievements);
  const count = Object.keys(unlocked).length;
  const latestId = Object.entries(unlocked).sort((a, b) => b[1] - a[1])[0]?.[0];
  const latest = ACHIEVEMENTS.find((a) => a.id === latestId);
  return (
    <Screen>
      <TopBar title="Achievements" />
      {/* Your character with the collection; the light behind him swells when a new badge arrives. */}
      <CharacterBanner height={190} pulseOn={count}>
        <View style={{ flex: 1, justifyContent: 'space-between' }}>
          <View style={{ gap: 4 }}>
            <Eyebrow text="Collection" />
            <Row gap={6} style={{ alignItems: 'baseline' }}><Txt v="hudL">{count}</Txt><Txt v="bodyS" color={colors.textTertiary}>of {ACHIEVEMENTS.length}</Txt></Row>
          </View>
          <ProgressBar progress={count / ACHIEVEMENTS.length} height={5} />
          <View style={{ gap: 2 }}>
            <Txt v="caption" color={colors.textTertiary}>{latest ? 'LATEST' : 'FIRST BADGE'}</Txt>
            <Txt v="bodyMStrong" numberOfLines={2}>{latest ? latest.name : 'Complete a mission to earn your first'}</Txt>
          </View>
        </View>
      </CharacterBanner>
      <StarterMarks />
      <Txt v="bodyS" color={colors.textSecondary}>Every badge here is for something you did in real life. Locked ones show what to aim for next.</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>
        {ACHIEVEMENTS.map((a) => <AchievementBadge key={a.id} name={a.name} rarity={a.rarity} locked={!unlocked[a.id]} detail={a.detail} />)}
      </View>
    </Screen>
  );
}
