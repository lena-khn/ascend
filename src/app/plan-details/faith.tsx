import { useState } from 'react';
import { View } from 'react-native';

import { GoalChip, PlanOption, PlanQuestion } from '@/components/plan-setup';
import { Button, Row, Screen, TopBar, Txt } from '@/components/ui';
import { FAITHS, PRACTICES } from '@/data/content';
import { currentAssessment, saveDetails } from '@/lib/plan-details';
import { colors } from '@/theme';

/** Spiritual practice for your plan. Its own screen (not part of onboarding). Private, never ranked. */
export default function FaithDetails() {
  const [a, setA] = useState(currentAssessment);
  const togglePractice = (p: string) => {
    const has = a.practices.includes(p);
    if (has) setA({ ...a, practices: a.practices.filter((x) => x !== p) });
    else if (a.practices.length < 3) setA({ ...a, practices: [...a.practices, p] });
  };
  return (
    <Screen footer={<Row gap={10}>
      <Button label="Skip" kind="ghost" style={{ flex: 1 }} onPress={() => saveDetails('faithSetAt', { ...a, faith: null, practices: [] })} />
      <Button label="Save" style={{ flex: 2 }} onPress={() => saveDetails('faithSetAt', a)} />
    </Row>}>
      <TopBar title="Spiritual practice" />
      <PlanQuestion title="Spiritual growth, your way" sub="Private. Never ranked." />
      <View style={{ gap: 8 }}>
        {FAITHS.map((f) => <PlanOption key={f} label={f === 'Not religious' ? 'Not religious — gratitude & purpose' : f} selected={a.faith === f} onPress={() => setA({ ...a, faith: f, practices: [] })} />)}
      </View>
      {a.faith && (
        <>
          <Txt v="headingS">Practices to strengthen</Txt>
          <Txt v="caption" color={colors.textTertiary}>Up to 3</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {PRACTICES[a.faith].map((p) => <GoalChip key={p} label={p} icon="sparkles" selected={a.practices.includes(p)} onPress={() => togglePractice(p)} />)}
          </View>
        </>
      )}
    </Screen>
  );
}
