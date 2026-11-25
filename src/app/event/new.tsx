import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { ProgressBar } from '@/components/rpg';
import { Loading, SignedIn } from '@/components/social';
import { Button, Card, Chip, Input, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { DURATIONS, MILESTONE_OPTIONS, TEMPLATES, XP_OPTIONS, type Template } from '@/data/challenge-templates';
import { CATEGORIES, create, createStatus, TRACKS, type StreakRule, type Track } from '@/lib/challenges';
import { addDays, dateKey, prettyDate } from '@/lib/dates';
import { useLoad } from '@/lib/social';
import { colors, radius } from '@/theme';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Create a community challenge. Unlocks at 2,500 XP (joining is always free); the server checks everything again. */
export default function NewChallenge() {
  return (
    <Screen>
      <TopBar title="New challenge" />
      <SignedIn>{() => <Gate />}</SignedIn>
    </Screen>
  );
}

/** Below the XP threshold, show progress and point to joining instead. */
function Gate() {
  const st = useLoad(createStatus, []);
  if (st.loading && !st.data) return <Loading />;
  if (st.error || !st.data) return <Loading error={st.error ?? 'Couldn’t check your XP. Try again in a moment.'} />;
  const { xp, needed, allowed } = st.data;
  if (allowed) return <Form />;
  const left = Math.max(0, needed - xp);
  return (
    <>
      <Card style={{ gap: 12 }}>
        <Txt v="caption" color={colors.textTertiary}>Unlocks at {needed.toLocaleString('en-US')} XP</Txt>
        <Txt v="headingM">Create your own challenge</Txt>
        <Txt v="bodyS" color={colors.textSecondary}>Challenge creators have shown up for a while first. You’re {left.toLocaleString('en-US')} XP away — every mission you complete counts.</Txt>
        <ProgressBar progress={Math.min(1, xp / needed)} height={8} />
        <Txt v="bodyS" color={colors.textTertiary}>{xp.toLocaleString('en-US')} / {needed.toLocaleString('en-US')} XP</Txt>
      </Card>
      <Button label="Join a challenge" icon="flag" onPress={() => router.replace('/events' as never)} />
      <Button label="Today’s missions" kind="secondary" onPress={() => router.replace('/' as never)} />
      <Txt v="caption" color={colors.textTertiary} center>Joining challenges is free for everyone. Only XP from real, completed missions counts.</Txt>
    </>
  );
}

function Form() {
  const today = dateKey();
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [category, setCategory] = useState('discipline');
  const [days, setDays] = useState<number>(30);
  const [custom, setCustom] = useState('');
  const [start, setStart] = useState(today);
  const [track, setTrack] = useState<Exclude<Track, 'xp'>>('checkin');
  const [minMinutes, setMinMinutes] = useState('20');
  const [proofRule, setProofRule] = useState('');
  const [frequency, setFrequency] = useState<'daily' | 'weekly'>('daily');
  const [perWeek, setPerWeek] = useState(3);
  const [target, setTarget] = useState<'all' | 'most'>('all');
  const [rest, setRest] = useState<number[]>([]);
  const [mode, setMode] = useState<'solo' | 'team'>('solo');
  const [visibility, setVisibility] = useState<'public' | 'invite'>('public');
  const [rule, setRule] = useState<StreakRule>('percent');
  const [percent, setPercent] = useState(80);
  const [combined, setCombined] = useState('5');
  const [max, setMax] = useState('');
  const [xp, setXp] = useState(100);
  const [milestones, setMilestones] = useState<number[]>([7, 14, 21, 30]);
  const [rules, setRules] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [template, setTemplate] = useState<string | null>(null);

  const length = days || Number(custom) || 0;
  const ends = length > 0 ? addDays(start, length - 1) : start;
  const scheduled = frequency === 'daily' ? Math.round(length * (7 - rest.length) / 7) : Math.floor(length / 7) * perWeek;
  const required = target === 'all' ? scheduled : Math.max(1, Math.round(scheduled * 0.8));

  const use = (t: Template) => {
    setTemplate(t.id); setTitle(t.title); setDesc(t.description); setCategory(t.category); setDays(t.days); setCustom(''); setTrack(t.track);
    setMinMinutes(String(t.minMinutes ?? 20)); setProofRule(t.proofRule ?? ''); setRest(t.restDays ?? []); setRules(t.rules.join('\n'));
    setRule(t.streakRule ?? 'percent'); setPercent(t.streakPercent ?? 80); setXp(Math.min(300, t.xp));
    setMilestones(MILESTONE_OPTIONS.filter((m) => m <= t.days && m >= 7).slice(0, 5));
  };
  // Opened from a template link (e.g. "Invite friends" on a self-control challenge): prefill it, invite-only.
  const { template: fromLink } = useLocalSearchParams<{ template?: string }>();
  const [linked, setLinked] = useState<string | null>(null);
  const linkedTemplate = TEMPLATES.find((x) => x.id === fromLink);
  if (linkedTemplate && linked !== linkedTemplate.id) { setLinked(linkedTemplate.id); use(linkedTemplate); setVisibility('invite'); }

  const submit = async () => {
    setErr(null);
    if (title.trim().length < 3) { setErr('Give it a name (3+ characters).'); return; }
    if (length < 3 || length > 365) { setErr('Choose a duration between 3 and 365 days.'); return; }
    if (track === 'proof' && proofRule.trim().length < 5) { setErr('Explain what counts as valid proof.'); return; }
    setBusy(true);
    try {
      const id = await create({
        title: title.trim(), description: desc.trim(), category, starts: start, ends, track, frequency, per_week: perWeek, rest_days: frequency === 'daily' ? rest : [],
        min_minutes: track === 'timed' ? Number(minMinutes) || 1 : 0, requires_proof: track === 'proof', proof_rule: proofRule.trim(), required_days: required,
        mode, visibility, streak_rule: rule, streak_percent: percent, streak_target: Number(combined) || 1, max_participants: Number(max) || 0,
        xp_reward: xp, milestones: milestones.filter((m) => m < required), rules: rules.split('\n').map((r) => r.trim()).filter(Boolean), template,
      });
      router.replace(`/event/${id}` as never);
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };

  return (
    <>
      <SectionHeader title="Start from a template" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {TEMPLATES.map((t) => (
          <Pressable key={t.id} accessibilityRole="button" accessibilityState={{ selected: template === t.id }} onPress={() => use(t)}
            style={{ width: 180, padding: 12, borderRadius: radius.lg, gap: 4, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: template === t.id ? colors.accent : colors.glassBorder }}>
            <Txt v="bodyMStrong" numberOfLines={2}>{t.title}</Txt>
            <Txt v="caption" color={colors.textTertiary}>{t.days} days · {TRACKS.find((x) => x.id === t.track)?.label}</Txt>
          </Pressable>
        ))}
      </ScrollView>

      <Input label="Name" value={title} onChangeText={setTitle} placeholder="30-Day Morning Routine Challenge" />
      <Input label="Objective" value={desc} onChangeText={setDesc} multiline placeholder="What everyone is working towards, in a sentence or two" />

      <Txt v="bodyS" color={colors.textSecondary}>Category</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{CATEGORIES.map((c) => <Chip key={c.id} label={c.label} selected={category === c.id} onPress={() => setCategory(c.id)} />)}</View>

      <SectionHeader title="When" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {DURATIONS.map((d) => <Chip key={d} label={`${d} days`} selected={days === d} onPress={() => { setDays(d); setCustom(''); }} />)}
        <Chip label="Custom" selected={days === 0} onPress={() => setDays(0)} />
      </View>
      {days === 0 && <Input label="Number of days (3–365)" value={custom} onChangeText={(t) => setCustom(t.replace(/\D/g, ''))} placeholder="45" />}
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {[[today, 'Today'], [addDays(today, 1), 'Tomorrow'], [addDays(today, ((8 - new Date().getDay()) % 7) || 7), 'Next Monday']].map(([d, l]) => <Chip key={l} label={l} selected={start === d} onPress={() => setStart(d)} />)}
      </Row>
      <Txt v="caption" color={colors.textTertiary}>{prettyDate(start)} to {prettyDate(ends)}</Txt>

      <SectionHeader title="How progress is recorded" />
      <View style={{ gap: 8 }}>
        {TRACKS.map((t) => (
          <Pressable key={t.id} accessibilityRole="radio" accessibilityState={{ selected: track === t.id }} onPress={() => setTrack(t.id)}
            style={{ padding: 12, borderRadius: radius.lg, borderWidth: 1, borderColor: track === t.id ? colors.accent : colors.glassBorder, backgroundColor: colors.glassCard }}>
            <Txt v="bodyMStrong">{t.label}</Txt><Txt v="bodyS" color={colors.textTertiary}>{t.sub}</Txt>
          </Pressable>
        ))}
      </View>
      {track === 'timed' && <Input label="Minimum minutes per day" value={minMinutes} onChangeText={(t) => setMinMinutes(t.replace(/\D/g, ''))} />}
      {track === 'proof' && <Input label="What counts as valid proof?" value={proofRule} onChangeText={setProofRule} multiline placeholder="A photo of your timer. No faces needed." />}

      <SectionHeader title="Requirement" />
      <Row gap={8}><Chip label="Every day" selected={frequency === 'daily'} onPress={() => setFrequency('daily')} /><Chip label="Times per week" selected={frequency === 'weekly'} onPress={() => setFrequency('weekly')} /></Row>
      {frequency === 'weekly' && <Row gap={8} style={{ flexWrap: 'wrap' }}>{[2, 3, 4, 5, 6].map((n) => <Chip key={n} label={`${n}× a week`} selected={perWeek === n} onPress={() => setPerWeek(n)} />)}</Row>}
      {frequency === 'daily' && (
        <>
          <Txt v="bodyS" color={colors.textSecondary}>Rest days (up to 3) — they never break a streak</Txt>
          <Row gap={6} style={{ flexWrap: 'wrap' }}>{DAYS.map((d, i) => <Chip key={d} label={d} selected={rest.includes(i)} onPress={() => setRest(rest.includes(i) ? rest.filter((x) => x !== i) : rest.length < 3 ? [...rest, i] : rest)} />)}</Row>
        </>
      )}
      <Txt v="bodyS" color={colors.textSecondary}>To complete the challenge</Txt>
      <Row gap={8}><Chip label="Every scheduled day" selected={target === 'all'} onPress={() => setTarget('all')} /><Chip label="Most days (80%)" selected={target === 'most'} onPress={() => setTarget('most')} /></Row>
      <Txt v="caption" color={colors.textTertiary}>{required} completion{required === 1 ? '' : 's'} to finish.</Txt>

      <SectionHeader title="People" />
      <Row gap={8}><Chip label="Individual" selected={mode === 'solo'} onPress={() => setMode('solo')} /><Chip label="Teams" selected={mode === 'team'} onPress={() => setMode('team')} /></Row>
      <Row gap={8}><Chip label="Anyone can join" selected={visibility === 'public'} onPress={() => setVisibility('public')} /><Chip label="Invitation only" selected={visibility === 'invite'} onPress={() => setVisibility('invite')} /></Row>
      <Input label="Participant limit (leave empty for unlimited)" value={max} onChangeText={(t) => setMax(t.replace(/\D/g, ''))} placeholder="Unlimited" />

      <SectionHeader title="Shared streak" />
      <Txt v="bodyS" color={colors.textSecondary}>The group keeps a streak when, each day:</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Chip label="Everyone completes" selected={rule === 'all'} onPress={() => setRule('all')} />
        <Chip label="A share of members" selected={rule === 'percent'} onPress={() => setRule('percent')} />
        <Chip label="A combined number" selected={rule === 'total'} onPress={() => setRule('total')} />
      </View>
      {rule === 'percent' && <Row gap={8} style={{ flexWrap: 'wrap' }}>{[50, 60, 70, 80, 90].map((p) => <Chip key={p} label={`${p}%`} selected={percent === p} onPress={() => setPercent(p)} />)}</Row>}
      {rule === 'total' && <Input label="Completions needed per day" value={combined} onChangeText={(t) => setCombined(t.replace(/\D/g, ''))} />}

      <SectionHeader title="Rewards" />
      <Txt v="bodyS" color={colors.textSecondary}>Completion XP (paid once, when 3+ people take part; capped fairly)</Txt>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>{XP_OPTIONS.map((x) => <Chip key={x} label={x ? `${x} XP` : 'None'} selected={xp === x} onPress={() => setXp(x)} />)}</Row>
      <Txt v="bodyS" color={colors.textSecondary}>Milestone badges</Txt>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>{MILESTONE_OPTIONS.filter((m) => m < required).map((m) => <Chip key={m} label={`Day ${m}`} selected={milestones.includes(m)} onPress={() => setMilestones(milestones.includes(m) ? milestones.filter((x) => x !== m) : [...milestones, m].sort((a, b) => a - b))} />)}</Row>

      <Input label="Rules (one per line)" value={rules} onChangeText={setRules} multiline placeholder={'Check in once a day\nRest when you need to'} />

      <Card style={{ gap: 6 }}>
        <Txt v="headingS">Summary</Txt>
        <Txt v="bodyS" color={colors.textSecondary}>{title.trim() || 'Untitled'} · {length} days from {prettyDate(start)} · {TRACKS.find((t) => t.id === track)?.label.toLowerCase()} · {required} to finish · {mode === 'team' ? 'teams' : 'individual'} · {visibility === 'public' ? 'anyone can join' : 'invitation only'}</Txt>
        <Txt v="caption" color={colors.textTertiary}>Everyone sees these rules before joining. Dates and scoring are locked once the challenge starts.</Txt>
      </Card>
      {err && <Txt v="bodyS" color={colors.danger} center>{err}</Txt>}
      <Button label={busy ? 'Creating…' : 'Create challenge'} disabled={busy} onPress={submit} />
    </>
  );
}
