import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, TextInput, View } from 'react-native';

import { Loading, PlayerAvatar, SignedIn } from '@/components/social';
import { Button, Card, Chip, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import * as ch from '@/lib/challenges';
import { photoUrl, useLoad } from '@/lib/social';
import { colors, radius, type } from '@/theme';

/** Creator dashboard: today's activity, proof review, participants, edits and cancelling. */
export default function ManageChallenge() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen>
      <TopBar title="Manage challenge" />
      <SignedIn>{() => <Manage id={id!} />}</SignedIn>
    </Screen>
  );
}

function Manage({ id }: { id: string }) {
  const [tick, setTick] = useState(0);
  const reload = () => setTick((t) => t + 1);
  const c = useLoad(() => ch.info(id), [id, tick]);
  const d = useLoad(() => ch.dashboard(id), [id, tick]);
  const queue = useLoad(() => ch.reviewQueue(id), [id, tick]);
  const people = useLoad(() => ch.board(id, 'overall'), [id, tick]);
  const [note, setNote] = useState<string | null>(null);

  if (c.loading && !c.data) return <Loading />;
  const x = c.data;
  if (!x) return <Loading error={c.error ?? 'This challenge isn’t available.'} />;
  if (!x.can_manage) return <Loading error="Only the creator can manage this challenge." />;
  const run = async (fn: () => Promise<unknown>, ok?: string) => { try { setNote(null); await fn(); if (ok) setNote(ok); reload(); } catch (e) { setNote((e as Error).message); } };

  return (
    <>
      <Txt v="displayM">{x.title}</Txt>
      {x.status === 'cancelled' && <Txt v="bodyS" color={colors.textTertiary}>This challenge was cancelled.</Txt>}
      {d.data && (
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {[[d.data.participants, 'People'], [d.data.joined_today, 'Joined today'], [d.data.done_today, 'Done today'], [d.data.pending_today, 'Not yet today'], [d.data.proofs_waiting, 'Proofs to review']].map(([v, k]) => (
            <Card key={k} style={{ flexBasis: '30%', flexGrow: 1, alignItems: 'center', paddingVertical: 12, gap: 2 }}><Txt v="hudM">{v}</Txt><Txt v="caption" color={colors.textTertiary} center>{k}</Txt></Card>
          ))}
        </Row>
      )}
      {note && <Txt v="bodyS" color={/\.$/.test(note) ? colors.textSecondary : colors.danger} center>{note}</Txt>}

      {x.requires_proof && (
        <>
          <SectionHeader title="Proof to review" />
          {queue.loading && !queue.data ? <Loading /> : (queue.data ?? []).length === 0 ? <Txt v="bodyS" color={colors.textTertiary}>Nothing waiting. New submissions appear here.</Txt> : (
            <View style={{ gap: 10 }}>{queue.data!.map((q) => <ReviewCard key={q.user_id + q.day} q={q} onDecide={(ok) => run(() => ch.review(id, q.user_id, q.day, ok), ok ? 'Approved.' : 'Not accepted.')} />)}</View>
          )}
          <Txt v="caption" color={colors.textTertiary}>Approve only what matches the rules. Approved completions are marked verified; you can’t review your own.</Txt>
        </>
      )}

      {(d.data?.pending_people ?? []).length > 0 && (
        <>
          <SectionHeader title="Not done yet today" />
          <Txt v="bodyS" color={colors.textSecondary}>{d.data!.pending_people.slice(0, 30).map((p) => p.name).join(', ')}{d.data!.pending_people.length > 30 ? ` and ${d.data!.pending_people.length - 30} more` : ''}</Txt>
          <Txt v="caption" color={colors.textTertiary}>They get a friendly reminder if they’ve turned reminders on. There’s no penalty for a missed day.</Txt>
        </>
      )}

      {x.status === 'active' && <Edit c={x} onSaved={() => run(async () => {}, 'Saved.')} />}

      <SectionHeader title="Participants" />
      {people.loading && !people.data ? <Loading /> : (
        <View style={{ gap: 8 }}>
          {(people.data ?? []).map((p) => (
            <Row key={p.user_id} gap={10} style={{ padding: 8, borderRadius: radius.lg, backgroundColor: colors.glassCard }}>
              <PlayerAvatar name={p.name} crest={p.crest} size={30} userId={p.user_id} hideLevel />
              <View style={{ flex: 1 }}><Txt v="bodyS">{p.is_me ? 'You' : p.name}</Txt><Txt v="caption" color={colors.textTertiary}>{p.done} done · streak {p.streak}</Txt></View>
              {!p.is_me && <RemoveButton onRemove={() => run(() => ch.removePerson(id, p.user_id), `${p.name} was removed.`)} />}
            </Row>
          ))}
        </View>
      )}

      {x.status === 'active' && <CancelBox onCancel={(reason) => run(() => ch.cancel(id, reason), 'Challenge cancelled. Everyone keeps what they earned.')} />}
      <Button label="Back to challenge" kind="ghost" onPress={() => router.back()} />
    </>
  );
}

function ReviewCard({ q, onDecide }: { q: ch.ReviewItem; onDecide: (ok: boolean) => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const video = !!q.proof_path && /\.(mp4|mov|m4v|webm)$/i.test(q.proof_path);
  useEffect(() => { if (q.proof_path && !video) photoUrl(q.proof_path).then(setUrl).catch(() => {}); }, [q.proof_path, video]);
  return (
    <Card style={{ gap: 8 }}>
      <Row between><Txt v="bodyMStrong">{q.name}</Txt><Txt v="caption" color={colors.textTertiary}>{q.day}</Txt></Row>
      {url && <Image source={{ uri: url }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: radius.lg, backgroundColor: colors.bgElevated }} contentFit="cover" accessibilityLabel={`Proof from ${q.name}`} />}
      {video && <Pressable onPress={async () => { const u = await photoUrl(q.proof_path!); if (u) Linking.openURL(u); }}><Txt v="bodyS" color={colors.accent}>Open video proof</Txt></Pressable>}
      {!q.proof_path && <Txt v="caption" color={colors.textTertiary}>No file attached.</Txt>}
      {!!q.note && <Txt v="bodyS" color={colors.textSecondary}>{q.note}</Txt>}
      {q.minutes > 0 && <Txt v="caption" color={colors.textTertiary}>{q.minutes} minutes</Txt>}
      <Row gap={8}><Button label="Approve" icon="check" style={{ flex: 1 }} onPress={() => onDecide(true)} /><Button label="Not accepted" kind="secondary" style={{ flex: 1 }} onPress={() => onDecide(false)} /></Row>
    </Card>
  );
}

function Edit({ c, onSaved }: { c: ch.ChallengeInfo; onSaved: () => void }) {
  const [title, setTitle] = useState(c.title);
  const [desc, setDesc] = useState(c.description);
  const [rules, setRules] = useState(c.rules.join('\n'));
  const [vis, setVis] = useState(c.visibility);
  const [cap, setCap] = useState(c.max_participants ? String(c.max_participants) : '');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      await ch.update(c.id, { title: title.trim(), description: desc.trim(), rules: rules.split('\n').map((r) => r.trim()).filter(Boolean), visibility: vis, max_participants: Number(cap) || 0 });
      onSaved();
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  return (
    <>
      <SectionHeader title="Edit" />
      <Card style={{ gap: 8 }}>
        <TextInput maxFontSizeMultiplier={1.3} value={title} onChangeText={setTitle} maxLength={80} placeholder="Title" placeholderTextColor={colors.textTertiary} accessibilityLabel="Title" style={[type.bodyM, input]} />
        <TextInput maxFontSizeMultiplier={1.3} value={desc} onChangeText={setDesc} maxLength={500} multiline placeholder="Description" placeholderTextColor={colors.textTertiary} accessibilityLabel="Description" style={[type.bodyM, input, { minHeight: 64, textAlignVertical: 'top', paddingTop: 10 }]} />
        <TextInput maxFontSizeMultiplier={1.3} value={rules} onChangeText={setRules} multiline placeholder="Rules, one per line" placeholderTextColor={colors.textTertiary} accessibilityLabel="Rules" style={[type.bodyM, input, { minHeight: 64, textAlignVertical: 'top', paddingTop: 10 }]} />
        <Row gap={8}>{(['public', 'invite'] as const).map((v) => <Chip key={v} label={v === 'public' ? 'Anyone can join' : 'Invitation only'} selected={vis === v || (v === 'invite' && vis === 'private')} onPress={() => setVis(v)} />)}</Row>
        <TextInput maxFontSizeMultiplier={1.3} value={cap} onChangeText={(t) => setCap(t.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="Participant limit (empty = no limit)" placeholderTextColor={colors.textTertiary} accessibilityLabel="Participant limit" style={[type.bodyM, input]} />
        <Txt v="caption" color={colors.textTertiary}>Dates, scoring and rewards are locked once the challenge starts, so it stays fair for everyone who joined.</Txt>
        <Button label={busy ? 'Saving…' : 'Save changes'} disabled={busy || title.trim().length < 3} onPress={save} />
        {err && <Txt v="bodyS" color={colors.danger}>{err}</Txt>}
      </Card>
    </>
  );
}

function RemoveButton({ onRemove }: { onRemove: () => void }) {
  const [sure, setSure] = useState(false);
  return (
    <Pressable accessibilityRole="button" onPress={() => (sure ? (setSure(false), onRemove()) : setSure(true))} hitSlop={6}>
      <Txt v="caption" color={sure ? colors.danger : colors.textTertiary}>{sure ? 'Confirm remove' : 'Remove'}</Txt>
    </Pressable>
  );
}

function CancelBox({ onCancel }: { onCancel: (reason: string) => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  if (!open) return <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={{ alignSelf: 'center' }}><Txt v="bodyS" color={colors.textTertiary}>Cancel challenge</Txt></Pressable>;
  return (
    <Card style={{ gap: 8 }}>
      <Txt v="bodyS" color={colors.textSecondary}>Cancel this challenge for everyone? Participants are told, and everything already earned stays in their history.</Txt>
      <TextInput maxFontSizeMultiplier={1.3} value={reason} onChangeText={setReason} maxLength={200} placeholder="Short reason (optional)" placeholderTextColor={colors.textTertiary} accessibilityLabel="Reason" style={[type.bodyM, input]} />
      <Row gap={8}><Button label="Cancel challenge" kind="secondary" style={{ flex: 1 }} onPress={() => onCancel(reason.trim())} /><Button label="Keep it" kind="ghost" style={{ flex: 1 }} onPress={() => setOpen(false)} /></Row>
    </Card>
  );
}

const input = { minHeight: 44, paddingHorizontal: 14, borderRadius: radius.lg, color: colors.textPrimary, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.glassBorder } as const;
