import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ProgressBar } from '@/components/rpg';
import { Row, Screen, tap, TopBar, Txt } from '@/components/ui';
import { pathStats } from '@/data/paths';
import { useApp } from '@/store/app';
import { colors, radius } from '@/theme';

/** The skill tree: ten real-life paths, each levelled only by XP from real actions. */
export default function SkillTree() {
  const s = useApp();
  const spiritual = s.profile.areas.includes('spiritual') || !!s.profile.faith;
  const paths = pathStats(s).filter((p) => p.id !== 'spirituality' || spiritual || p.xp > 0).sort((a, b) => b.xp - a.xp);
  return (
    <Screen>
      <TopBar title="Skill tree" />
      <Txt v="bodyM" color={colors.textSecondary}>Every path grows only from missions you actually complete. Your character gets stronger because you do.</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>
        {paths.map((p) => {
          const node = [...p.nodes].reverse().find((n) => n.level <= p.level && p.xp > 0);
          return (
            <Pressable key={p.id} accessibilityLabel={`${p.name}, level ${p.level}`} onPress={() => { tap(); router.push(`/tree/${p.id}` as never); }}
              style={({ pressed }) => ({ width: '48.5%', padding: 14, gap: 10, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: p.xp > 0 ? colors.accent : colors.glassBorder, opacity: pressed ? 0.85 : 1 })}>
              <Row between>
                <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: p.xp > 0 ? colors.accentSoft : colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name={p.icon} size={20} color={p.xp > 0 ? colors.accentLight : colors.textTertiary} />
                </View>
                <Txt v="hudM" color={p.xp > 0 ? colors.textPrimary : colors.textTertiary}>{p.private ? '·' : `LV ${p.level}`}</Txt>
              </Row>
              <View style={{ gap: 2 }}>
                <Txt v="headingS">{p.name}</Txt>
                <Txt v="bodyS" color={colors.textTertiary} numberOfLines={1}>{node ? node.title : 'Not started'}</Txt>
              </View>
              <ProgressBar progress={p.xp > 0 ? p.progress : 0} height={5} />
            </Pressable>
          );
        })}
      </View>
      <Txt v="caption" color={colors.textTertiary} center>Spirituality is private: it is never ranked or shared.</Txt>
    </Screen>
  );
}
