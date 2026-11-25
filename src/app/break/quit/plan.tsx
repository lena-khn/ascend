import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Choices, Field } from '@/components/break';
import { Button, Row, Screen, SectionHeader, success, TopBar, Txt } from '@/components/ui';
import { categoryInfo } from '@/lib/quit-core';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

const valid = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s.trim());

/** A personal quit plan: reasons, triggers, what to do instead, how to change your surroundings, who to call. */
export default function QuitPlanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useApp((s) => s.quit.timers.find((x) => x.id === id));
  const update = useApp((s) => s.updateQuit);
  const notif = useApp((s) => s.quit.notif);
  const setNotif = useApp((s) => s.setQuitNotif);
  const info = t ? categoryInfo(t.category) : null;
  const [reasons, setReasons] = useState(t?.plan.reasons ?? '');
  const [triggers, setTriggers] = useState<string[]>(t?.plan.triggers ?? []);
  const [alternatives, setAlternatives] = useState<string[]>(t?.plan.alternatives ?? []);
  const [strategies, setStrategies] = useState<string[]>(t?.plan.strategies ?? []);
  const [supporter, setSupporter] = useState(t?.plan.supporter ?? '');
  const [own, setOwn] = useState('');
  const [time, setTime] = useState('');
  if (!t || !info) return <Screen><TopBar title="Quit plan" /><Txt v="bodyM">This timer no longer exists.</Txt></Screen>;

  const save = () => {
    update(t.id, { plan: { reasons: reasons.trim(), triggers, alternatives, strategies, supporter: supporter.trim() } });
    success();
    router.back();
  };

  return (
    <Screen footer={<Button label="Save my plan" onPress={save} />}>
      <TopBar title="My quit plan" />

      <SectionHeader title="Why I’m doing this" />
      <Field value={reasons} onChangeText={setReasons} placeholder="In your own words" multiline />

      <SectionHeader title="My triggers" />
      <Choices multi options={[...new Set([...triggers, ...info.triggers])]} value={triggers} onChange={setTriggers} />

      <SectionHeader title="What I’ll do instead" />
      <Choices multi options={[...new Set([...alternatives, ...info.alternatives])]} value={alternatives} onChange={setAlternatives} />
      <Row gap={8}>
        <View style={{ flex: 1, minWidth: 0 }}><Field value={own} onChangeText={setOwn} placeholder="Add your own" /></View>
        <Button label="Add" kind="secondary" disabled={!own.trim()} style={{ height: 48 }} onPress={() => { setAlternatives([...new Set([...alternatives, own.trim()])]); setOwn(''); }} />
      </Row>

      <SectionHeader title="Changing my surroundings" />
      <Choices multi options={[...new Set([...strategies, ...info.strategies])]} value={strategies} onChange={setStrategies} />

      <SectionHeader title="Someone I can contact" />
      <Field value={supporter} onChangeText={setSupporter} placeholder="e.g. my sister, a friend, a quit line" />

      <SectionHeader title="My tricky times" />
      <Txt v="bodyS" color={colors.textSecondary}>A support reminder at these times.</Txt>
      <Choices multi options={notif.cravingTimes} value={notif.cravingTimes} onChange={(v) => setNotif({ cravingTimes: v })} />
      <Row gap={8}>
        <View style={{ flex: 1, minWidth: 0 }}><Field value={time} onChangeText={setTime} placeholder="HH:MM, e.g. 17:30" /></View>
        <Button label="Add" kind="secondary" disabled={!valid(time) || notif.cravingTimes.length >= 3} style={{ height: 48 }} onPress={() => { setNotif({ cravingTimes: [...new Set([...notif.cravingTimes, time.trim()])].sort(), cravings: true }); setTime(''); }} />
      </Row>
    </Screen>
  );
}
