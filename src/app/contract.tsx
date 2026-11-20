import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { OptionRow } from '@/components/onboarding';
import { Button, Card, Chip, Input, Row, Screen, TopBar, Toggle, Txt } from '@/components/ui';
import { ARC_RULES, CHALLENGES } from '@/data/content';
import { dateKey, prettyDate } from '@/lib/dates';
import { useApp } from '@/store/app';
import { colors, pillarColors } from '@/theme';

export default function Contract() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useApp();
  const def = CHALLENGES.find((c) => c.id === id);
  const existing = s.arc?.challengeId === id ? s.arc : null;
  const [days, setDays] = useState(existing?.days ?? def?.days ?? 30);
  const [why, setWhy] = useState(existing?.why ?? '');
  const [picked, setPicked] = useState<string[]>(existing?.rules.map((r) => r.id) ?? ['workout', 'read', 'wake']);
  const [custom, setCustom] = useState('');
  const [customRules, setCustomRules] = useState(existing?.rules.filter((r) => r.id.startsWith('custom-')) ?? []);
  const [share, setShare] = useState(existing?.shareWithGroup ?? true);
  const [signed, setSigned] = useState(false);
  const name = s.profile.name || 'I';

  const rules = [...ARC_RULES.filter((r) => picked.includes(r.id)), ...customRules];
  const sign = () => {
    s.startArc({ challengeId: id === 'custom' ? 'growth-75' : id ?? 'winter-arc', startDate: existing?.startDate ?? dateKey(), days, rules, why: why.trim(), shareWithGroup: share });
    s.signArc();
    setSigned(true);
    setTimeout(() => router.replace(`/challenge/${id === 'custom' ? 'growth-75' : id}`), 900);
  };

  return (
    <Screen footer={<Button label={signed ? 'Signed ✓' : 'Sign my contract'} disabled={!rules.length || signed} onPress={sign} />}>
      <TopBar title="Commitment contract" />
      <Txt v="displayM">{def ? def.name : 'Custom challenge'}</Txt>
      <Txt v="bodyM" color={colors.textSecondary}>Pick 3–6 rules you can really keep. Every rule is yours to change; nobody has to live the same life.</Txt>
      <Txt v="bodyS" color={colors.textSecondary}>Length</Txt>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>{[30, 60, 75, 90, 120].map((d) => <Chip key={d} label={`${d} days`} selected={days === d} onPress={() => setDays(d)} />)}</Row>
      <Input label="Why I’m doing this" value={why} onChangeText={setWhy} placeholder="To prove to myself I can follow through" />
      <Txt v="headingS">Rules</Txt>
      <View style={{ gap: 8 }}>
        {ARC_RULES.map((r) => <OptionRow key={r.id} label={r.text} selected={picked.includes(r.id)} color={pillarColors[r.pillar]} onPress={() => setPicked(picked.includes(r.id) ? picked.filter((x) => x !== r.id) : picked.length + customRules.length < 6 ? [...picked, r.id] : picked)} />)}
        {customRules.map((r) => <OptionRow key={r.id} label={r.text} selected onPress={() => setCustomRules(customRules.filter((x) => x.id !== r.id))} />)}
      </View>
      <Row gap={8} style={{ alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}><Input label="Add your own rule" value={custom} onChangeText={setCustom} placeholder="Build my garden: one small project a week" /></View>
        <Button label="Add" kind="secondary" style={{ height: 52 }} disabled={!custom.trim() || rules.length >= 6} onPress={() => { setCustomRules([...customRules, { id: `custom-${Date.now()}`, text: custom.trim(), pillar: 'growth', perWeek: 1 }]); setCustom(''); }} />
      </Row>
      <Card>
        <Row between><Txt v="bodyMStrong">Share with my accountability group</Txt><Toggle label="Share contract" value={share} onChange={setShare} /></Row>
        <Txt v="bodyS" color={colors.textTertiary}>Shown on your profile. Spiritual rules stay private either way.</Txt>
      </Card>
      <Card accent={colors.accent} style={{ gap: 8 }}>
        <Txt v="hudS" color={colors.accentLight}>THE CONTRACT</Txt>
        <Txt v="bodyM">{name === 'I' ? 'I' : `I, ${name},`} commit to {days} days starting {prettyDate(existing?.startDate ?? dateKey())}. I’ll keep {rules.length} rules, check in daily, and when I miss a day I’ll come back the next one.</Txt>
      </Card>
    </Screen>
  );
}
