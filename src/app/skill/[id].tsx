import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Icon } from '@/components/icon';
import { Button, Card, Empty, Row, Screen, TopBar, Txt } from '@/components/ui';
import { SKILLS, skillUnlocked } from '@/data/skills';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

export default function SkillDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useApp();
  const sk = SKILLS.find((x) => x.id === id);
  if (!sk) return <Screen><TopBar /><Empty icon="bolt" title="Skill not found" body="Pick one from Training." /></Screen>;
  const open = skillUnlocked(sk, s.skills);
  const step = s.skills[sk.id] ?? 0;
  return (
    <Screen>
      <TopBar title={sk.name} />
      <Txt v="bodyM" color={colors.textSecondary}>{sk.muscles}. Pass a step by hitting its target with clean form in two separate sessions, then move on. Never skip ahead.</Txt>
      {!open && (
        <Card accent={colors.textTertiary}>
          <Row gap={8}><Icon name="lock" size={16} color={colors.textSecondary} /><Txt v="headingS">Build the base first</Txt></Row>
          {sk.requires?.map((r) => { const req = SKILLS.find((x) => x.id === r.skill)!; return <Txt key={r.skill} v="bodyS" color={colors.textSecondary}>• {req.name}: reach step {r.step} ({req.steps[r.step - 1]?.name}). You’re on step {(s.skills[r.skill] ?? 0) + 1}.</Txt>; })}
        </Card>
      )}
      <View style={{ gap: 8 }}>
        {sk.steps.map((st, i) => {
          const passed = i < step;
          const current = i === step && open;
          return (
            <Card key={st.name} accent={current ? colors.accent : undefined} style={{ opacity: !open || i > step ? 0.55 : 1 }}>
              <Row between>
                <Row gap={10}><Txt v="hudM" color={passed ? colors.accentLight : colors.textTertiary}>{passed ? '✓' : i + 1}</Txt><Txt v="headingS">{st.name}</Txt></Row>
                <Txt v="hudS" color={colors.textSecondary}>{st.target}</Txt>
              </Row>
              {current && (
                <>
                  {st.cues.map((c) => <Txt key={c} v="bodyS" color={colors.textSecondary}>• {c}</Txt>)}
                  {st.mistakes.map((m) => <Txt key={m} v="bodyS" color={colors.danger}>✕ {m}</Txt>)}
                  <Button label="I passed this step" onPress={() => s.setSkill(sk.id, step + 1)} />
                </>
              )}
            </Card>
          );
        })}
      </View>
      {step > 0 && <Button label="Go back a step" kind="ghost" onPress={() => s.setSkill(sk.id, step - 1)} />}
    </Screen>
  );
}
