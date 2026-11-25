import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { Icon } from '@/components/icon';
import { SignaturePad } from '@/components/signature';
import { DEFAULT_STATEMENT, PromiseDocument, promiseStatus } from '@/components/transformation';
import { Button, Card, Chip, Row, Screen, success, tap, TopBar, Txt } from '@/components/ui';
import { addDays, dateKey, prettyDate, weekday } from '@/lib/dates';
import { isArchived } from '@/lib/habits';
import { useApp } from '@/store/app';
import { colors, radius, type } from '@/theme';

const DURATIONS = [30, 90, 180, 365];
const STEPS = ['Now', 'Vision', 'Why', 'Commit', 'Dates', 'Message', 'Sign'] as const;

/**
 * The Promise to My Future Self. With a signed promise: the document, to reread any time
 * (and renew when it's due). Otherwise, or with ?new=1: a short, one-question-per-page flow.
 */
export default function PromiseScreen() {
  const { new: fresh } = useLocalSearchParams<{ new?: string }>();
  const s = useApp();
  const active = s.promises.at(-1);
  const [writing, setWriting] = useState(!active || fresh === '1');
  const [done, setDone] = useState(false);

  if (done) return <Signed />;
  if (!writing && active) {
    const st = promiseStatus(active)!;
    const older = s.promises.slice(0, -1).reverse();
    return (
      <Screen>
        <TopBar title="My promise" />
        <Card style={{ gap: 8 }}>
          <Row between>
            <Txt v="headingS">{st.started ? `Day ${st.day} of ${st.total}` : `Starts ${prettyDate(active.startDate)}`}</Txt>
            <Txt v="bodyS" color={colors.textSecondary}>{Math.round(st.progress * 100)}%</Txt>
          </Row>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.bgRaised, overflow: 'hidden' }}>
            <View style={{ width: `${st.progress * 100}%`, height: 6, backgroundColor: colors.accent }} />
          </View>
        </Card>
        {st.renew && (
          <Card accent={colors.accent}>
            <Txt v="headingS">{st.finished ? 'You reached the end of your promise' : 'A year since you made this promise'}</Txt>
            <Txt v="bodyS" color={colors.textSecondary}>Look back at who you were when you signed it. Then decide what you promise next.</Txt>
            <Button label="Renew my promise" onPress={() => setWriting(true)} />
          </Card>
        )}
        <PromiseDocument p={active} />
        {older.length > 0 && <Txt v="headingS">Earlier promises</Txt>}
        {older.map((p) => <PromiseDocument key={p.id} p={p} />)}
        {!st.renew && <Button label="Rewrite my promise" kind="ghost" onPress={() => setWriting(true)} />}
      </Screen>
    );
  }
  return <Wizard renewalOf={active?.id} onDone={() => setDone(true)} />;
}

function Wizard({ renewalOf, onDone }: { renewalOf?: string; onDone: () => void }) {
  const s = useApp();
  const prev = s.promises.at(-1);
  const [step, setStep] = useState(-1); // -1 = intro
  const [current, setCurrent] = useState('');
  const [vision, setVision] = useState(prev?.vision ?? '');
  const [reasons, setReasons] = useState(prev?.reasons ?? '');
  const habits = s.habits.filter((h) => !isArchived(h)).map((h) => h.title);
  const [commitments, setCommitments] = useState<string[]>(prev?.commitments ?? habits.slice(0, 3));
  const [custom, setCustom] = useState('');
  const nextMonday = addDays(dateKey(), ((8 - weekday(dateKey())) % 7) || 7);
  const [start, setStart] = useState(dateKey());
  const [days, setDays] = useState(prev?.days ?? 90);
  const [message, setMessage] = useState('');
  const [statement, setStatement] = useState(DEFAULT_STATEMENT);
  const [name, setName] = useState(s.profile.name);
  const [signature, setSignature] = useState('');

  const canNext = [current.trim(), vision.trim(), reasons.trim(), commitments.length > 0, true, true, name.trim() && signature][step] ?? true;
  const next = () => {
    if (step < STEPS.length - 1) { tap(); setStep(step + 1); return; }
    success();
    s.signPromise({ startDate: start, days, current: current.trim(), vision: vision.trim(), reasons: reasons.trim(), commitments, message: message.trim(), statement: statement.trim() || DEFAULT_STATEMENT, name: name.trim(), signature, renewalOf });
    onDone();
  };

  if (step === -1) {
    return (
      <Screen footer={<Button label={renewalOf ? 'Write my next promise' : 'Begin'} onPress={() => setStep(0)} />}>
        <TopBar />
        <Animated.View entering={FadeIn.duration(500)} style={{ alignItems: 'center', gap: 14, paddingTop: 30 }}>
          <View style={{ width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft, borderWidth: 1, borderColor: colors.glassBorder }}>
            <Icon name="pen" size={36} color={colors.accent} />
          </View>
          <Txt v="hudS" color={colors.accentLight} style={{ letterSpacing: 3 }}>{renewalOf ? 'A NEW CHAPTER' : 'BEFORE YOU BEGIN'}</Txt>
          <Txt v="displayM" center>A promise to your future self</Txt>
          <Txt v="bodyL" color={colors.textSecondary} center>Seven short questions. Be honest — nobody else reads this unless you choose to show them.</Txt>
          <Txt v="bodyM" color={colors.textSecondary} center>At the end you sign it with your finger. You can reread it whenever you need a reminder of why you started.</Txt>
          <Card style={{ alignSelf: 'stretch' }}>
            <Row gap={10}><Icon name="shield" size={16} color={colors.textSecondary} /><Txt v="bodyS" color={colors.textSecondary} style={{ flex: 1 }}>This is a voluntary, personal promise to yourself — not a legal agreement. It stays private on this device.</Txt></Row>
          </Card>
        </Animated.View>
      </Screen>
    );
  }

  const ask = (title: string, hint: string, value: string, set: (t: string) => void, placeholder: string) => (
    <Animated.View key={step} entering={FadeInDown.duration(300)} style={{ gap: 12 }}>
      <Txt v="displayM">{title}</Txt>
      <Txt v="bodyM" color={colors.textSecondary}>{hint}</Txt>
      <TextInput maxFontSizeMultiplier={1.3} value={value} onChangeText={set} multiline autoFocus placeholder={placeholder} placeholderTextColor={colors.textTertiary}
        style={[type.bodyL, { color: colors.textPrimary, minHeight: 150, padding: 16, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder, textAlignVertical: 'top' }]} />
    </Animated.View>
  );

  return (
    <Screen footer={<Button label={step === STEPS.length - 1 ? 'Sign my promise' : 'Continue'} disabled={!canNext} onPress={next} />}>
      <Row between style={{ height: 56 }}>
        <Pressable accessibilityLabel="Back" onPress={() => { tap(); setStep(step - 1); }} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="chevL" size={20} />
        </Pressable>
        <Row gap={5}>
          {STEPS.map((x, i) => <View key={x} style={{ width: i === step ? 20 : 7, height: 7, borderRadius: 4, backgroundColor: i <= step ? colors.accent : colors.bgRaised }} />)}
        </Row>
        <View style={{ width: 40 }} />
      </Row>

      {step === 0 && ask('Where are you right now?', 'Your current situation, honestly. Energy, body, habits, mood, work — whatever feels true today.', current, setCurrent, 'I’m tired most days, I skip workouts and spend too long on my phone…')}
      {step === 1 && ask('Who do you want to become?', 'Describe the person you’re working towards. Not a body or a number — a person.', vision, setVision, 'Someone who keeps their word, trains 4 times a week and reads every night…')}
      {step === 2 && ask('Why does this matter to you?', 'The reason you’ll remember on the hard days.', reasons, setReasons, 'I want to be proud of myself. I want to be there for my family…')}
      {step === 3 && (
        <Animated.View key={step} entering={FadeInDown.duration(300)} style={{ gap: 12 }}>
          <Txt v="displayM">What will you work on, consistently?</Txt>
          <Txt v="bodyM" color={colors.textSecondary}>Pick from your habits or add your own. Keep it realistic — fewer promises, kept, beat many promises broken.</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {[...new Set([...habits, ...commitments])].map((c) => <Chip key={c} label={c} selected={commitments.includes(c)} onPress={() => setCommitments(commitments.includes(c) ? commitments.filter((x) => x !== c) : [...commitments, c])} />)}
          </View>
          <Row gap={8}>
            <TextInput maxFontSizeMultiplier={1.3} value={custom} onChangeText={setCustom} placeholder="Add a commitment" placeholderTextColor={colors.textTertiary} onSubmitEditing={() => { if (custom.trim()) { setCommitments([...commitments, custom.trim()]); setCustom(''); } }}
              style={[type.bodyM, { flex: 1, color: colors.textPrimary, height: 46, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }]} />
            <Pressable accessibilityLabel="Add commitment" onPress={() => { if (custom.trim()) { tap(); setCommitments([...commitments, custom.trim()]); setCustom(''); } }} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="plus" size={20} color={colors.textOnAccent} />
            </Pressable>
          </Row>
        </Animated.View>
      )}
      {step === 4 && (
        <Animated.View key={step} entering={FadeInDown.duration(300)} style={{ gap: 14 }}>
          <Txt v="displayM">When does it start, and for how long?</Txt>
          <Txt v="bodyS" color={colors.textSecondary}>Start</Txt>
          <Row gap={8}>
            <Chip label="Today" selected={start === dateKey()} onPress={() => setStart(dateKey())} />
            <Chip label="Tomorrow" selected={start === addDays(dateKey(), 1)} onPress={() => setStart(addDays(dateKey(), 1))} />
            <Chip label={`Mon ${prettyDate(nextMonday).split(' ').slice(-1)[0]}`} selected={start === nextMonday} onPress={() => setStart(nextMonday)} />
          </Row>
          <Txt v="bodyS" color={colors.textSecondary}>Duration</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {DURATIONS.map((d) => (
              <Pressable key={d} onPress={() => { tap(); setDays(d); }} accessibilityState={{ selected: days === d }} style={{ width: '47.5%', padding: 16, gap: 2, borderRadius: radius.xl, backgroundColor: days === d ? colors.accentSoft : colors.glassCard, borderWidth: 1, borderColor: days === d ? colors.accent : colors.glassBorder }}>
                <Txt v="hudL">{d}</Txt>
                <Txt v="bodyS" color={colors.textSecondary}>{d === 30 ? 'days · a strong start' : d === 90 ? 'days · real change' : d === 180 ? 'days · a new normal' : 'days · a different person'}</Txt>
              </Pressable>
            ))}
          </View>
          <Txt v="bodyS" color={colors.textTertiary}>Ends {prettyDate(addDays(start, days - 1))}. You’ll be invited to renew when it does.</Txt>
        </Animated.View>
      )}
      {step === 5 && ask('A message to your future self', `Write to the person you’ll be on ${prettyDate(addDays(start, days - 1))}. You’ll see it again.`, message, setMessage, 'Hey. If you’re reading this, you kept going…')}
      {step === 6 && (
        <Animated.View key={step} entering={FadeInDown.duration(300)} style={{ gap: 14 }}>
          <Txt v="displayM">Your promise</Txt>
          <TextInput maxFontSizeMultiplier={1.3} value={statement} onChangeText={setStatement} multiline
            style={[type.bodyM, { color: colors.textPrimary, fontStyle: 'italic', minHeight: 130, padding: 16, lineHeight: 22, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder, textAlignVertical: 'top' }]} />
          <Txt v="caption" color={colors.textTertiary}>Make it yours — edit the words if you like.</Txt>
          <Txt v="bodyS" color={colors.textSecondary}>Your name</Txt>
          <TextInput maxFontSizeMultiplier={1.3} value={name} onChangeText={setName} placeholder="Your name" placeholderTextColor={colors.textTertiary}
            style={[type.bodyL, { color: colors.textPrimary, height: 50, paddingHorizontal: 18, borderRadius: radius.pill, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }]} />
          <Txt v="bodyS" color={colors.textSecondary}>Signature</Txt>
          <SignaturePad value={signature} onChange={setSignature} />
          <Txt v="caption" color={colors.textTertiary} center>A voluntary personal promise to yourself. Not a legal agreement.</Txt>
        </Animated.View>
      )}
    </Screen>
  );
}

/** The signing moment. */
function Signed() {
  const p = useApp((s) => s.promises.at(-1));
  return (
    <Screen footer={<View style={{ gap: 10 }}><Button label="Write a letter to future me" icon="pen" onPress={() => router.replace('/letters/new' as never)} /><Button label="Done" kind="ghost" onPress={() => router.replace('/transformation' as never)} /></View>}>
      <Animated.View entering={FadeIn.duration(700)} style={{ alignItems: 'center', gap: 12, paddingTop: 40 }}>
        <Txt v="hudS" color={colors.accentLight} style={{ letterSpacing: 4 }}>PROMISE MADE</Txt>
        <Txt v="displayL" center>Day one starts {p && p.startDate === dateKey() ? 'today' : p ? prettyDate(p.startDate) : 'now'}.</Txt>
        <Txt v="bodyL" color={colors.textSecondary} center>Saved. You can reread it any time from My transformation.</Txt>
      </Animated.View>
      {p && <PromiseDocument p={p} />}
    </Screen>
  );
}
