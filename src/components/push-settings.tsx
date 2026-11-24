import { useState } from 'react';
import { View } from 'react-native';

import { Loading } from '@/components/social';
import { Card, Row, SectionHeader, Toggle, Txt } from '@/components/ui';
import { registerForPush, unregisterPush } from '@/lib/push';
import { fetchMyProfile, saveMyProfile, useLoad } from '@/lib/social';
import { colors } from '@/theme';

// Community notification kinds the server sends (it skips the kinds you switch off).
const KINDS: { id: string; label: string; def: boolean }[] = [
  { id: 'mention', label: 'Mentions', def: true },
  { id: 'reply', label: 'Replies', def: true },
  { id: 'comment', label: 'Comments on your posts', def: true },
  { id: 'friend_request', label: 'Friend requests', def: true },
  { id: 'friend_accept', label: 'Accepted friend requests', def: true },
  { id: 'group_added', label: 'Added to a group', def: true },
  { id: 'guild_invite', label: 'Guild invites', def: true },
  { id: 'guild_request', label: 'Guild join requests', def: true },
  { id: 'server_request', label: 'Server join requests', def: true },
  { id: 'challenge_invite', label: 'Challenge invites', def: true },
  { id: 'challenge_complete', label: 'Challenge badges', def: true },
  { id: 'challenge_milestone', label: 'Challenge milestones', def: true },
  { id: 'challenge_streak', label: 'Group streak milestones', def: true },
  { id: 'challenge_nudge', label: 'Group needs one more today', def: true },
  { id: 'challenge_overtaken', label: 'Someone moved ahead in a challenge', def: false },
  { id: 'challenge_update', label: 'Someone finished a challenge you’re in', def: false },
  { id: 'challenge_joined', label: 'People joining your challenge', def: false },
  { id: 'challenge_review', label: 'Proof waiting for your review', def: true },
  { id: 'challenge_cancelled', label: 'Challenge cancelled', def: true },
  { id: 'rank_up', label: 'Ranking climbs', def: true },
  { id: 'rank_passed', label: 'A friend passed you', def: true },
  { id: 'reaction', label: 'Reactions', def: false },
  { id: 'follow', label: 'New followers', def: false },
];

function Line({ label, sub, value, onChange }: { label: string; sub?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Row between style={{ paddingVertical: 8 }}>
      <View style={{ flex: 1, paddingRight: 12 }}><Txt v="bodyMStrong">{label}</Txt>{sub ? <Txt v="bodyS" color={colors.textTertiary}>{sub}</Txt> : null}</View>
      <Toggle label={label} value={value} onChange={onChange} />
    </Row>
  );
}

/** Push notifications when the app is closed, and which community events the server notifies you about. Signed-in only. */
export function PushSettings({ me }: { me: string }) {
  const prof = useLoad(fetchMyProfile, [me]);
  const [edit, setEdit] = useState<{ push?: boolean; messages?: boolean; prefs?: Record<string, boolean> }>({});
  const [note, setNote] = useState<string | null>(null);
  if (prof.loading) return <Loading />;
  const push = edit.push ?? prof.data?.push_enabled ?? true;
  const messages = edit.messages ?? prof.data?.push_messages ?? true;
  const prefs = edit.prefs ?? prof.data?.notify_prefs ?? {};

  const setPush = async (v: boolean) => {
    setEdit((e) => ({ ...e, push: v })); setNote(null);
    try {
      if (v) {
        const r = await registerForPush(true);
        if (r === 'denied') { setEdit((e) => ({ ...e, push: false })); setNote('Notifications are blocked for ASCEND in your phone settings.'); return; }
        if (r === 'unavailable') { setEdit((e) => ({ ...e, push: false })); setNote('Lock-screen alerts for community activity arrive in an upcoming update. You’ll still see them under Notifications in the app, and your habit reminders work as usual.'); return; }
        if (r === 'unsupported') setNote('Push works in the iOS and Android app, not on the web.');
      } else await unregisterPush();
      await saveMyProfile(me, { push_enabled: v });
    } catch (e) { setNote((e as Error).message); }
  };
  const setKind = async (k: string, v: boolean) => {
    const next = { ...prefs, [k]: v };
    setEdit((e) => ({ ...e, prefs: next }));
    await saveMyProfile(me, { notify_prefs: next }).catch(() => {});
  };

  return (
    <>
      <SectionHeader title="When the app is closed" />
      <Card style={{ gap: 0 }}>
        <Line label="Push notifications" sub="Community updates on your lock screen" value={push} onChange={setPush} />
        <Line label="New message alerts" sub="Shown only as “New message”, never who sent it or what it says" value={messages} onChange={async (v) => { setEdit((e) => ({ ...e, messages: v })); await saveMyProfile(me, { push_messages: v }).catch(() => {}); }} />
        {note && <Txt v="bodyS" color={colors.textSecondary}>{note}</Txt>}
      </Card>
      <SectionHeader title="Community alerts" />
      <Card style={{ gap: 0 }}>
        {KINDS.map((k) => <Line key={k.id} label={k.label} value={prefs[k.id] ?? k.def} onChange={(v) => setKind(k.id, v)} />)}
        <Txt v="bodyS" color={colors.textTertiary} style={{ paddingTop: 6 }}>At most 200 a day; repeats within 10 minutes are merged. Mute a single chat from its info screen.</Txt>
      </Card>
    </>
  );
}
