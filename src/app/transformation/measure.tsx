import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Button, Card, Chip, Row, Screen, SectionHeader, success, tap, TopBar, Txt } from '@/components/ui';
import { prettyDate } from '@/lib/dates';
import { useApp, type Measurement } from '@/store/app';
import { colors, radius, type } from '@/theme';

const FIELDS = ['weight', 'waist', 'chest', 'arms', 'hips'] as const;
const goBack = () => { if (router.canGoBack()) router.back(); else router.replace('/transformation' as never); };

/** Optional body measurements. One entry per day; all fields optional. */
export default function Measure() {
  const s = useApp();
  const last = s.measurements[0];
  const [unit, setUnit] = useState<Measurement['unit']>(last?.unit ?? 'metric');
  const [v, setV] = useState<Record<string, string>>({});
  const any = FIELDS.some((f) => Number(v[f]) > 0);
  const save = () => {
    const m: Omit<Measurement, 'id' | 'date'> = { unit };
    for (const f of FIELDS) if (Number(v[f]) > 0) m[f] = Number(v[f]);
    success();
    s.addMeasurement(m);
    goBack();
  };
  const u = (f: string) => (f === 'weight' ? (unit === 'metric' ? 'kg' : 'lb') : unit === 'metric' ? 'cm' : 'in');

  return (
    <Screen footer={<Button label="Save measurements" disabled={!any} onPress={save} />}>
      <TopBar title="Measurements" />
      <Txt v="bodyS" color={colors.textSecondary}>Optional and private. Measure at the same time of day, ideally in the morning. Fill in only what you want to track.</Txt>
      <Row gap={8}>
        <Chip label="kg / cm" selected={unit === 'metric'} onPress={() => setUnit('metric')} />
        <Chip label="lb / in" selected={unit === 'imperial'} onPress={() => setUnit('imperial')} />
      </Row>
      {FIELDS.map((f) => (
        <Row key={f} between>
          <Txt v="bodyMStrong" style={{ width: 80 }}>{f[0].toUpperCase() + f.slice(1)}</Txt>
          <TextInput maxFontSizeMultiplier={1.3} value={v[f] ?? ''} onChangeText={(t) => setV({ ...v, [f]: t.replace(/[^0-9.]/g, '') })} keyboardType="decimal-pad" placeholder={last?.[f] ? String(last[f]) : '–'} placeholderTextColor={colors.textTertiary}
            style={[type.hudM, { flex: 1, color: colors.textPrimary, height: 48, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder, textAlign: 'right' }]} />
          <Txt v="bodyS" color={colors.textTertiary} style={{ width: 28, textAlign: 'right' }}>{u(f)}</Txt>
        </Row>
      ))}

      {s.measurements.length > 0 && <SectionHeader title="History" />}
      {s.measurements.map((m) => (
        <Card key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 }}>
          <View style={{ flex: 1 }}>
            <Txt v="bodyMStrong">{prettyDate(m.date)}</Txt>
            <Txt v="caption" color={colors.textTertiary}>{FIELDS.filter((f) => m[f]).map((f) => `${f} ${m[f]}`).join(' · ')}</Txt>
          </View>
          <Pressable onPress={() => { tap(); s.removeMeasurement(m.id); }} hitSlop={8}><Txt v="bodyS" color={colors.textTertiary}>Delete</Txt></Pressable>
        </Card>
      ))}
    </Screen>
  );
}
