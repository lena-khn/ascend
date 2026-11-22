import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Card, Pill, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { CHALLENGES } from '@/data/content';
import { useApp } from '@/store/app';
import { colors, pillarColors, radius } from '@/theme';

export default function Challenges() {
  const arc = useApp((s) => s.arc);
  const flagship = CHALLENGES.find((c) => c.flagship)!;
  return (
    <Screen>
      <TopBar title="Challenges" />
      <Pressable onPress={() => router.push(`/challenge/${flagship.id}`)} accessibilityRole="button">
        <LinearGradient colors={[colors.bgSurface, colors.bgElevated]} style={{ borderRadius: radius.xxl, padding: 20, gap: 10, borderWidth: 1, borderColor: colors.borderSubtle }}>
          <Pill label="FLAGSHIP · 90 DAYS" color={colors.accentLight} bg={colors.accentSoft} />
          <Txt v="displayL">Winter Arc</Txt>
          <Txt v="bodyM" color={colors.textSecondary}>{flagship.blurb}</Txt>
          <Row between>
            <Txt v="bodyS" color={colors.textTertiary}>{flagship.days} days · real check-ins</Txt>
            <Txt v="hudS" color={colors.accent}>{arc?.challengeId === flagship.id ? 'JOINED' : `+${flagship.reward.toLocaleString('en-US')} XP`}</Txt>
          </Row>
        </LinearGradient>
      </Pressable>
      <SectionHeader title="More seasons" />
      <View style={{ gap: 10 }}>
        {CHALLENGES.filter((c) => !c.flagship).map((c) => (
          <Card key={c.id} onPress={() => router.push(`/challenge/${c.id}`)}>
            <Row>
              <View style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: pillarColors[c.pillar] }} />
              <View style={{ flex: 1, gap: 4 }}>
                <Txt v="hudS" color={colors.textTertiary}>{c.tag}</Txt>
                <Txt v="headingS">{c.name}</Txt>
                <Txt v="bodyS" color={colors.textSecondary}>{c.blurb}</Txt>
                <Txt v="caption" color={colors.textTertiary}>{c.days} days · +{c.reward.toLocaleString('en-US')} XP</Txt>
              </View>
              <Icon name="chevR" size={18} color={colors.textTertiary} />
            </Row>
          </Card>
        ))}
      </View>
      <Card onPress={() => router.push('/contract?id=custom')}>
        <Row>
          <Icon name="plus" size={20} color={colors.accent} />
          <View style={{ flex: 1 }}><Txt v="headingS">Create a custom challenge</Txt><Txt v="bodyS" color={colors.textSecondary}>Your length, your rules. Invite friends privately.</Txt></View>
        </Row>
      </Card>
    </Screen>
  );
}
