import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Field } from '@/components/break';
import { CategoryGrid, SafetyCard, ToggleLine, Tray, TrayOption, WhenPicker } from '@/components/quit';
import { Button, Card, Chip, Row, Screen, SectionHeader, success, TopBar, Txt } from '@/components/ui';
import { categoryInfo, DAY, isNicotine, MAX_CUSTOM_HOURS, milestoneLabel, type Money, type QuitCategory, type QuitGoal, type Usage } from '@/lib/quit-core';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

const num = (s: string) => { const n = Number(s.replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : undefined; };

/** Start (or edit) a quit timer. Everything except the category is optional. */
export default function NewQuit() {
  const { id, category: catParam } = useLocalSearchParams<{ id?: string; category?: QuitCategory }>();
  const existing = useApp((s) => s.quit.timers.find((t) => t.id === id));
  const add = useApp((s) => s.addQuit);
  const update = useApp((s) => s.updateQuit);
  const [category, setCategory] = useState<QuitCategory | null>(existing?.category ?? catParam ?? null);
  const info = category ? categoryInfo(category) : null;
  const [title, setTitle] = useState(existing?.title ?? (info && category !== 'custom' ? info.title : ''));
  const [goal, setGoal] = useState<QuitGoal>(existing?.goal ?? 'quit');
  const [limitAmount, setLimitAmount] = useState(existing?.limit ? String(existing.limit.amount) : '');
  const [limitUnit, setLimitUnit] = useState(existing?.limit?.unit ?? info?.unit ?? 'times');
  const [limitPer, setLimitPer] = useState<'day' | 'week'>(existing?.limit?.per ?? 'day');
  const [when, setWhen] = useState<'now' | 'earlier'>('now');
  const [startedAt, setStartedAt] = useState(() => Date.now() - DAY);
  const [money, setMoney] = useState(existing?.money ? String(existing.money.amount) : '');
  const [moneyPer, setMoneyPer] = useState<Money['per']>(existing?.money?.per ?? 'week');
  const [currency, setCurrency] = useState(existing?.money?.currency ?? 'EUR');
  const [usage, setUsage] = useState(existing?.usage ? String(existing.usage.amount) : '');
  const [usageUnit, setUsageUnit] = useState(existing?.usage?.unit ?? info?.unit ?? 'times');
  const [why, setWhy] = useState(existing?.plan.reasons ?? '');
  const [custom, setCustom] = useState<number[]>(existing?.customMilestones ?? []);
  const [customDays, setCustomDays] = useState('');
  const [risk, setRisk] = useState<'yes' | 'no' | 'unsure' | null>(null);
  const [ack, setAck] = useState(!!existing?.safetyAck);

  const pick = (c: QuitCategory) => {
    setCategory(c);
    const i = categoryInfo(c);
    setTitle(c === 'custom' ? '' : i.title);
    setLimitUnit(i.unit);
    setUsageUnit(i.unit);
  };
  const urgent = info?.safety?.level === 'urgent';
  const alcoholRisk = category === 'alcohol' && goal === 'quit' && (risk === 'yes' || risk === 'unsure');
  const needAck = !existing && urgent && goal === 'quit' && (category !== 'alcohol' || alcoholRisk);
  const ready = !!category && title.trim().length >= 2 && (!needAck || ack) && (category !== 'alcohol' || goal === 'reduce' || !!existing || risk !== null);

  const save = () => {
    if (!category) return;
    const data = {
      title: title.trim(), goal,
      limit: goal === 'reduce' && num(limitAmount) ? { amount: num(limitAmount)!, unit: limitUnit.trim() || 'times', per: limitPer } : undefined,
      money: num(money) ? { amount: num(money)!, per: moneyPer, currency } : undefined,
      usage: num(usage) ? { amount: num(usage)!, per: 'day' as Usage['per'], unit: usageUnit.trim() || 'times' } : undefined,
      customMilestones: custom,
      safetyAck: ack ? existing?.safetyAck ?? Date.now() : undefined,
    };
    if (existing) {
      update(existing.id, { ...data, plan: { ...existing.plan, reasons: why.trim() } });
      router.back();
      return;
    }
    const nid = add({ ...data, category, why, startedAt: when === 'now' ? Date.now() : startedAt });
    success();
    router.replace(`/break/quit/${nid}` as never);
  };

  return (
    <Screen footer={<Button label={existing ? 'Save changes' : 'Start my timer'} disabled={!ready} onPress={save} />}>
      <TopBar title={existing ? 'Edit timer' : 'Quit Counter'} />
      {!existing && (
        <>
          <Txt v="bodyM" color={colors.textSecondary}>What do you want to quit or cut down?</Txt>
          <CategoryGrid value={category} onChange={pick} />
        </>
      )}

      {category && (
        <>
          <SectionHeader title="Name" />
          <Field value={title} onChangeText={setTitle} placeholder={category === 'custom' ? 'e.g. Energy drinks' : info!.title} />

          <SectionHeader title="Goal" />
          <Tray label="Goal">
            <TrayOption on={goal === 'quit'} onPress={() => setGoal('quit')} label="Quit" sub="stop completely" />
            <TrayOption on={goal === 'reduce'} onPress={() => setGoal('reduce')} label="Cut down" sub="set a limit" />
          </Tray>
          {goal === 'reduce' && (
            <View style={{ gap: 8 }}>
              <Txt v="bodyS" color={colors.textSecondary}>Your limit ({info!.limitHint}). The timer counts time since you last went over it.</Txt>
              <Row gap={8}>
                <View style={{ width: 84 }}><Field value={limitAmount} onChangeText={setLimitAmount} placeholder="2" /></View>
                <View style={{ flex: 1, minWidth: 0 }}><Field value={limitUnit} onChangeText={setLimitUnit} placeholder="drinks" /></View>
              </Row>
              <Tray label="Limit per">
                <TrayOption on={limitPer === 'day'} onPress={() => setLimitPer('day')} label="a day" />
                <TrayOption on={limitPer === 'week'} onPress={() => setLimitPer('week')} label="a week" />
              </Tray>
            </View>
          )}

          {category === 'alcohol' && goal === 'quit' && !existing && (
            <View style={{ gap: 8 }}>
              <Txt v="headingS">Do you drink every day, or feel unwell (shaky, sweaty, anxious) when you stop?</Txt>
              <Tray label="Daily drinking or withdrawal">
                <TrayOption on={risk === 'yes'} onPress={() => setRisk('yes')} label="Yes" />
                <TrayOption on={risk === 'unsure'} onPress={() => setRisk('unsure')} label="Not sure" />
                <TrayOption on={risk === 'no'} onPress={() => setRisk('no')} label="No" />
              </Tray>
            </View>
          )}
          {(category !== 'alcohol' || alcoholRisk || risk === 'no' || goal === 'reduce') && <SafetyCard category={category} />}
          {needAck && <ToggleLine value={ack} onChange={setAck} label="I’ll get medical advice before stopping suddenly" />}

          {!existing && (
            <>
              <SectionHeader title="When did you start?" />
              <Tray label="Start">
                <TrayOption on={when === 'now'} onPress={() => setWhen('now')} label="Right now" />
                <TrayOption on={when === 'earlier'} onPress={() => setWhen('earlier')} label="Earlier" sub="pick a date" />
              </Tray>
              {when === 'earlier' && (
                <>
                  <WhenPicker value={startedAt} onChange={setStartedAt} />
                </>
              )}
            </>
          )}

          {goal === 'quit' && (
            <>
              <SectionHeader title="Money (optional)" />
              <Txt v="bodyS" color={colors.textSecondary}>Usual spend</Txt>
              <Row gap={8}>
                <View style={{ width: 96 }}><Field value={money} onChangeText={setMoney} placeholder="40" /></View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Tray label="Currency">
                    {['EUR', 'USD', 'GBP'].map((c) => <TrayOption key={c} on={currency === c} onPress={() => setCurrency(c)} label={c === 'EUR' ? '€' : c === 'USD' ? '$' : '£'} />)}
                  </Tray>
                </View>
              </Row>
              <Tray label="Spent per">
                {(['day', 'week', 'month'] as const).map((p) => <TrayOption key={p} on={moneyPer === p} onPress={() => setMoneyPer(p)} label={`a ${p}`} />)}
              </Tray>
              {(isNicotine(category) || category === 'alcohol') && (
                <>
                  <Txt v="bodyS" color={colors.textSecondary}>Usual amount a day</Txt>
                  <Row gap={8}>
                    <View style={{ width: 84 }}><Field value={usage} onChangeText={setUsage} placeholder="10" /></View>
                    <View style={{ flex: 1, minWidth: 0 }}><Field value={usageUnit} onChangeText={setUsageUnit} placeholder={info!.unit} /></View>
                  </Row>
                </>
              )}
            </>
          )}

          <SectionHeader title="Why it matters to you" />
          <Field value={why} onChangeText={setWhy} placeholder="Optional. Shown when a craving comes." multiline />

          <SectionHeader title="Custom milestones (optional)" />
          <Row gap={8}>
            <View style={{ flex: 1, minWidth: 0 }}><Field value={customDays} onChangeText={setCustomDays} placeholder="Days, e.g. 45" /></View>
            <Button label="Add" kind="secondary" disabled={!num(customDays)} style={{ height: 48 }} onPress={() => {
              const h = Math.round(num(customDays)! * 24);
              if (h > 0 && h <= MAX_CUSTOM_HOURS) setCustom([...new Set([...custom, h])].sort((a, b) => a - b));
              setCustomDays('');
            }} />
          </Row>
          {custom.length > 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {custom.map((h) => <Chip key={h} label={`${milestoneLabel(h)} ✕`} onPress={() => setCustom(custom.filter((x) => x !== h))} />)}
            </View>
          )}
          <Card><Txt v="caption" color={colors.textTertiary}>ASCEND is not a medical service.</Txt></Card>
        </>
      )}
    </Screen>
  );
}
