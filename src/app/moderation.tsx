import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Loading, Segmented, SignedIn } from '@/components/social';
import { Button, Card, Chip, Input, Row, Screen, TopBar, Txt } from '@/components/ui';
import { ago, modAppeals, modClearAvatar, modDecideAppeal, modHideChallenge, modHideServer, modQueue, modResolve, modRestrict, useLoad, type QueueItem } from '@/lib/social';
import { colors } from '@/theme';

/** Moderator console: report queue, restrictions, appeals. The server rejects non-moderators. */
export default function Moderation() {
  return (
    <Screen>
      <TopBar title="Moderation" />
      <SignedIn>{() => <Console />}</SignedIn>
    </Screen>
  );
}

function Console() {
  const [tab, setTab] = useState<'open' | 'actioned' | 'dismissed' | 'appeals'>('open');
  const q = useLoad(() => (tab === 'appeals' ? Promise.resolve([] as QueueItem[]) : modQueue(tab)), [tab]);
  const a = useLoad(() => (tab === 'appeals' ? modAppeals() : Promise.resolve([])), [tab]);
  return (
    <>
      <Segmented items={[{ id: 'open', label: 'Open' }, { id: 'actioned', label: 'Removed' }, { id: 'dismissed', label: 'Dismissed' }, { id: 'appeals', label: 'Appeals' }] as const} value={tab} onChange={setTab} />
      <Txt v="caption" color={colors.textTertiary}>Private chats are end-to-end encrypted: for chat reports you only see text the reporter chose to include. Act on public content; for chats, restrict accounts when the submitted evidence is clear.</Txt>
      {tab === 'appeals' ? (a.loading ? <Loading /> : a.error ? <Loading error={a.error} /> : (a.data ?? []).length === 0 ? <Txt v="bodyS" color={colors.textTertiary} center>No open appeals.</Txt> : a.data!.map((x) => <AppealCard key={x.id} x={x} onDone={a.reload} />))
        : q.loading ? <Loading /> : q.error ? <Loading error={q.error} /> : (q.data ?? []).length === 0 ? <Txt v="bodyS" color={colors.textTertiary} center>Nothing here.</Txt> : q.data!.map((r) => <ReportCard key={r.id} r={r} open={tab === 'open'} onDone={q.reload} />)}
    </>
  );
}

function ReportCard({ r, open, onDone }: { r: QueueItem; open: boolean; onDone: () => void }) {
  const [note, setNote] = useState('');
  const [hours, setHours] = useState(24);
  const [err, setErr] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>) => { try { setErr(null); await fn(); onDone(); } catch (e) { setErr((e as Error).message); } };
  return (
    <Card style={{ gap: 8 }}>
      <Row between><Txt v="hudS" color={colors.accentLight}>{(r.kind.charAt(0).toUpperCase() + r.kind.slice(1)).replace('_', ' ')}</Txt><Txt v="caption" color={colors.textTertiary}>{ago(r.created_at)} ago</Txt></Row>
      <Txt v="bodyMStrong">{r.reason}</Txt>
      <Txt v="bodyS" color={colors.textSecondary}>Reported: <Txt v="bodyS" color={colors.textPrimary} onPress={() => r.reported_user && router.push(`/player/${r.reported_user}` as never)}>{r.reported_name ?? 'unknown'}</Txt> · {r.reports_on_user} report{r.reports_on_user === 1 ? '' : 's'} in 30 days · by {r.reporter_name}</Txt>
      {r.public_body && <View style={{ padding: 10, borderRadius: 10, backgroundColor: colors.bgSurface }}><Txt v="bodyM">{r.public_body}</Txt></View>}
      {r.content && <View style={{ padding: 10, borderRadius: 10, backgroundColor: colors.bgSurface, gap: 4 }}><Txt v="caption" color={colors.textTertiary}>Submitted by reporter</Txt><Txt v="bodyM">{r.content}</Txt></View>}
      {r.kind === 'server' && r.server_id && open && (
        <Row gap={8}>
          <Button label="Remove server" style={{ flex: 1 }} onPress={() => run(() => modHideServer(r.server_id!, true))} />
          <Button label="Dismiss" kind="secondary" style={{ flex: 1 }} onPress={() => run(() => modResolve(r.id, 'dismiss', note))} />
        </Row>
      )}
      {r.kind === 'challenge' && r.event_id && (
        <Row gap={8}>
          <Button label="Open challenge" kind="ghost" style={{ flex: 1 }} onPress={() => router.push(`/event/${r.event_id}` as never)} />
          {open && <Button label="Remove challenge" style={{ flex: 1 }} onPress={() => run(() => modHideChallenge(r.event_id!, true))} />}
        </Row>
      )}
      {r.kind === 'user' && r.reported_user && open && <Button label="Remove profile picture" kind="ghost" onPress={() => run(() => modClearAvatar(r.reported_user!))} />}
      {r.kind === 'dm' && !r.content && <Txt v="bodyS" color={colors.textTertiary}>Encrypted chat — the reporter didn’t include message text.</Txt>}
      {r.resolution && <Txt v="caption" color={colors.textTertiary}>Note: {r.resolution}</Txt>}
      {open && (
        <>
          <Input label="Note to include (shown to the person if content is removed)" value={note} onChangeText={setNote} />
          <Row gap={8}>
            {['room_message', 'activity', 'comment'].includes(r.kind) && <Button label="Remove" style={{ flex: 1 }} onPress={() => run(() => modResolve(r.id, 'remove', note || r.reason))} />}
            <Button label="Dismiss" kind="secondary" style={{ flex: 1 }} onPress={() => run(() => modResolve(r.id, 'dismiss', note))} />
          </Row>
          {r.reported_user && (
            <>
              <Row gap={6} style={{ flexWrap: 'wrap' }}>{[24, 72, 168, 0].map((h) => <Chip key={h} label={h === 0 ? 'Until lifted' : h < 48 ? '24 h' : h < 100 ? '3 days' : '7 days'} selected={hours === h} onPress={() => setHours(h)} />)}</Row>
              <Row gap={8}>
                <Button label="Mute" kind="secondary" style={{ flex: 1 }} onPress={() => run(async () => { await modRestrict(r.reported_user!, 'mute', hours, note || r.reason); await modResolve(r.id, r.kind === 'dm' || r.kind === 'user' ? 'dismiss' : 'remove', `Muted: ${note || r.reason}`); })} />
                <Button label="Suspend" kind="secondary" style={{ flex: 1 }} onPress={() => run(async () => { await modRestrict(r.reported_user!, 'suspend', hours, note || r.reason); await modResolve(r.id, r.kind === 'dm' || r.kind === 'user' ? 'dismiss' : 'remove', `Suspended: ${note || r.reason}`); })} />
              </Row>
            </>
          )}
        </>
      )}
      {err && <Txt v="bodyS" color={colors.danger}>{err}</Txt>}
    </Card>
  );
}

function AppealCard({ x, onDone }: { x: Awaited<ReturnType<typeof modAppeals>>[number]; onDone: () => void }) {
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const run = async (accept: boolean) => { try { await modDecideAppeal(x.id, accept, note); onDone(); } catch (e) { setErr((e as Error).message); } };
  return (
    <Card style={{ gap: 8 }}>
      <Txt v="bodyMStrong">{x.name} · {x.restriction_kind ? `${x.restriction_kind}: ${x.restriction_reason}` : `removal: ${x.report_reason}`}</Txt>
      <Txt v="bodyM" color={colors.textSecondary}>“{x.body}”</Txt>
      <Input label="Decision note" value={note} onChangeText={setNote} />
      <Row gap={8}><Button label="Accept" style={{ flex: 1 }} onPress={() => run(true)} /><Button label="Reject" kind="secondary" style={{ flex: 1 }} onPress={() => run(false)} /></Row>
      {err && <Txt v="bodyS" color={colors.danger}>{err}</Txt>}
    </Card>
  );
}
