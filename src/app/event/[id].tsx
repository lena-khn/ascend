import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { ReportSheet } from '@/components/chat-ui';
import { SharedStreak, statusOf } from '@/components/challenges';
import { PostCard } from '@/components/feed';
import { Icon } from '@/components/icon';
import { ProgressBar } from '@/components/rpg';
import { Loading, MEDALS, PlayerAvatar, Segmented, SignedIn } from '@/components/social';
import { Button, Card, Row, Screen, SectionHeader, tap, TopBar, Txt } from '@/components/ui';
import * as ch from '@/lib/challenges';
import { prettyDate } from '@/lib/dates';
import { claimEventBadge, fetchFriends, fetchPost, uploadPostPhoto, uploadPostVideo, useLoad } from '@/lib/social';
import { useApp } from '@/store/app';
import { colors, radius, type } from '@/theme';

/** One challenge: rules, today's completion, shared streak, leaderboard, teams and announcements. */
export default function ChallengeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen>
      <TopBar title="Challenge" />
      <SignedIn>{(me) => <Detail id={id!} me={me} />}</SignedIn>
    </Screen>
  );
}

function Detail({ id, me }: { id: string; me: string }) {
  const [tick, setTick] = useState(0);
  const reload = () => setTick((t) => t + 1);
  const c = useLoad(() => ch.info(id), [id, tick]);
  const mine = useLoad(() => ch.me(id), [id, tick]);
  const group = useLoad(() => ch.group(id), [id, tick]);
  const [note, setNote] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  // Completions and joins by anyone update this page live.
  useEffect(() => ch.live(me, id, reload), [me, id]);

  if (c.loading && !c.data) return <Loading />;
  const x = c.data;
  if (!x) return <Loading error={c.error ?? 'This challenge isn’t available.'} />;
  const st = x.status === 'cancelled' ? 'Cancelled' : statusOf(x.starts, x.ends);
  const running = st === 'Live' && x.status === 'active';
  const run = async (fn: () => Promise<unknown>, ok?: string) => { try { setNote(null); await fn(); if (ok) setNote(ok); reload(); } catch (e) { setNote((e as Error).message); } };

  return (
    <>
      <Txt v="caption" color={st === 'Live' ? colors.accentLight : colors.textTertiary}>{st}{x.kind === 'team' ? ' · Team competition' : x.kind === 'guild' ? ' · Guild vs guild' : ''}{x.official ? ' · Official' : ''}</Txt>
      <Txt v="displayM">{x.title}</Txt>
      {!!x.description && <Txt v="bodyM" color={colors.textSecondary}>{x.description}</Txt>}
      <Row gap={10}>
        {[[prettyDate(x.starts), 'Starts'], [prettyDate(x.ends), 'Ends'], [String(x.participants) + (x.max_participants ? `/${x.max_participants}` : ''), 'People']].map(([v, k]) => (
          <Card key={k} style={{ flex: 1, alignItems: 'center', paddingVertical: 12, gap: 2 }}><Txt v="bodyMStrong" center>{v}</Txt><Txt v="caption" color={colors.textTertiary}>{k}</Txt></Card>
        ))}
      </Row>
      {!x.official && x.creator_name && <Txt v="caption" color={colors.textTertiary}>Created by {x.creator_name}</Txt>}

      {x.joined && mine.data && <Today c={x} m={mine.data} me={me} running={running} onDone={reload} />}

      {!x.joined && <Rules c={x} />}
      {!x.joined && x.status === 'active' && st !== 'Ended' && (
        <Button label={x.left_before ? 'Rejoin challenge' : 'Join challenge'} onPress={() => run(() => ch.join(id, true), 'You’re in. Good luck.')} />
      )}
      {note && <Txt v="bodyS" color={/\.$/.test(note) ? colors.textSecondary : colors.danger} center>{note}</Txt>}

      {group.data && group.data.members > 0 && x.track !== 'xp' && (
        <SharedStreak g={group.data} title={x.kind === 'team' ? 'Whole challenge shared streak' : 'Shared streak'} rule={ch.ruleText(x)} />
      )}
      {x.kind === 'team' && <Teams c={x} me={me} onChange={reload} />}

      <Board c={x} me={me} tick={tick} />

      {x.joined && (
        <Row gap={8}>
          <Button label="Discussion" icon="message" kind="secondary" style={{ flex: 1 }} onPress={() => router.push(`/server/${id}?event=${encodeURIComponent(x.title)}` as never)} />
          <InviteButton id={id} />
        </Row>
      )}
      {x.can_manage && !x.official && <Button label="Manage challenge" icon="settings" kind="secondary" onPress={() => router.push(`/event/manage/${id}` as never)} />}

      <Announcements id={id} me={me} tick={tick} />

      {x.joined && <Rules c={x} />}
      <Row gap={16} style={{ justifyContent: 'center' }}>
        {!x.can_manage && <Pressable accessibilityRole="button" onPress={() => setReporting(true)}><Txt v="bodyS" color={colors.textTertiary}>Report challenge</Txt></Pressable>}
        {x.joined && !confirmLeave && <Pressable accessibilityRole="button" onPress={() => setConfirmLeave(true)}><Txt v="bodyS" color={colors.textTertiary}>Leave challenge</Txt></Pressable>}
      </Row>
      {confirmLeave && (
        <Card style={{ gap: 8 }}>
          <Txt v="bodyS" color={colors.textSecondary}>Leave this challenge? Your completed days and rewards stay in your history.</Txt>
          <Row gap={8}><Button label="Leave" kind="secondary" style={{ flex: 1 }} onPress={() => { setConfirmLeave(false); run(() => ch.join(id, false), 'You left the challenge.'); }} /><Button label="Stay" kind="ghost" style={{ flex: 1 }} onPress={() => setConfirmLeave(false)} /></Row>
        </Card>
      )}
      <ReportSheet visible={reporting} onClose={() => setReporting(false)} onSubmit={(reason) => ch.report(id, null, reason) as Promise<void>} />
    </>
  );
}

/** Rules shown before joining (and below the page once joined). */
function Rules({ c }: { c: ch.ChallengeInfo }) {
  const lines = [
    ch.trackLabel(c.track) + (c.track === 'timed' ? ` — at least ${c.min_minutes} minutes` : ''),
    c.frequency === 'weekly' ? `${c.per_week} times a week` : 'Once a day',
    `${c.required} completion${c.required === 1 ? '' : 's'} to finish`,
    ch.restText(c.rest_days),
    `Shared streak: ${ch.ruleText(c).toLowerCase()}`,
    ...(c.requires_proof ? [`Proof: ${c.proof_rule || 'a photo or video'} — reviewed by the creator; it counts once approved`] : []),
    c.xp_reward ? `Reward: up to ${c.xp_reward} XP and a completion badge` : 'Reward: completion badge',
    ...(c.milestones.some((m) => m < c.required) ? [`Milestone badges at day ${c.milestones.filter((m) => m < c.required).join(', ')}`] : []),
  ];
  return (
    <Card style={{ gap: 8 }}>
      <Txt v="headingS">How it works</Txt>
      {lines.map((l) => <Row key={l} gap={10} style={{ alignItems: 'flex-start' }}><Icon name="check" size={14} color={colors.accentLight} /><Txt v="bodyS" style={{ flex: 1 }}>{l}</Txt></Row>)}
      {c.rules.length > 0 && <Txt v="bodyMStrong" style={{ marginTop: 4 }}>Rules</Txt>}
      {c.rules.map((r) => <Row key={r} gap={10} style={{ alignItems: 'flex-start' }}><Txt v="bodyS" color={colors.textTertiary}>•</Txt><Txt v="bodyS" style={{ flex: 1 }}>{r}</Txt></Row>)}
      <Txt v="caption" color={colors.textTertiary}>Only real completions count. Premium gives no advantage. Missing a day never erases what you’ve done.</Txt>
    </Card>
  );
}

/** Today's completion and personal progress. */
function Today({ c, m, me, running, onDone }: { c: ch.ChallengeInfo; m: ch.Me; me: string; running: boolean; onDone: () => void }) {
  const minor = useApp((s) => s.assessment?.age === '13–17');
  const [minutes, setMinutes] = useState(String(c.min_minutes || ''));
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const pct = Math.min(1, m.done / Math.max(1, c.required));
  const restToday = c.frequency === 'daily' && c.rest_days.includes(new Date().getDay());

  const record = async (proof?: { base64?: string; uri?: string; video?: boolean; mime?: string }) => {
    setBusy(true); setMsg(null);
    try {
      const path = proof ? (proof.video ? await uploadPostVideo(me, proof.uri!, proof.mime ?? 'video/mp4') : await uploadPostPhoto(me, proof.base64!)) : null;
      const r = await ch.checkin(c.id, { minutes: Number(minutes) || 0, note: text.trim(), proof: path });
      setMsg(r === 'pending' ? 'Sent for review. It counts once the creator approves it.' : 'Done for today. Nice work.');
      onDone();
    } catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  };
  const pickProof = async (video: boolean) => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: [video ? 'videos' : 'images'], base64: !video, quality: 0.6, videoMaxDuration: 60, exif: false });
    const a = r.assets?.[0];
    if (!r.canceled && a) record({ base64: a.base64 ?? undefined, uri: a.uri, video, mime: a.mimeType ?? undefined });
  };

  return (
    <Card accent={m.today_done ? colors.success : undefined} style={{ gap: 10 }}>
      <Row between>
        <Txt v="headingS">Today</Txt>
        <Txt v="caption" color={m.today_done ? colors.success : colors.textTertiary}>
          {m.today_done ? (c.frequency === 'weekly' ? 'This week done' : 'Done') : m.today_status === 'pending' ? 'Awaiting review' : m.today_status === 'rejected' ? 'Not accepted' : restToday ? 'Rest day' : 'Open'}
        </Txt>
      </Row>
      <ProgressBar progress={pct} height={8} />
      <Txt v="bodyS" color={colors.textSecondary}>{m.done} of {c.required} · your streak {m.streak} · best {m.best}{m.pending ? ` · ${m.pending} awaiting review` : ''}{m.verified ? ` · ${m.verified} verified` : ''}</Txt>
      {m.awards.length > 0 && <Row gap={6} style={{ flexWrap: 'wrap' }}>{m.awards.map((a) => <View key={a} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, height: 24, borderRadius: radius.pill, backgroundColor: colors.bgElevated }}><Icon name="crown" size={11} color={colors.accentLight} /><Txt v="caption">{ch.awardLabel(a)}</Txt></View>)}</Row>}

      {c.track === 'xp' ? (
        <>
          <Txt v="bodyS" color={colors.textTertiary}>This challenge counts your qualifying missions automatically.</Txt>
          {m.done >= c.required && !m.awards.includes('complete') && <Button label="Claim your badge" icon="crown" onPress={async () => { await claimEventBadge(c.id).catch(() => {}); onDone(); }} />}
        </>
      ) : running && !m.today_done && m.today_status !== 'pending' && !restToday && (
        <>
          {c.track === 'timed' && <TextInput maxFontSizeMultiplier={1.3} value={minutes} onChangeText={(t) => setMinutes(t.replace(/\D/g, ''))} keyboardType="number-pad" placeholder={`Minutes (at least ${c.min_minutes})`} placeholderTextColor={colors.textTertiary} accessibilityLabel="Minutes" style={[type.bodyM, inputStyle]} />}
          {(c.track === 'reflection' || c.track === 'proof') && <TextInput maxFontSizeMultiplier={1.3} value={text} onChangeText={setText} multiline maxLength={500} placeholder={c.track === 'reflection' ? 'What did you do or learn today?' : 'Optional note'} placeholderTextColor={colors.textTertiary} accessibilityLabel="Note" style={[type.bodyM, inputStyle, { minHeight: 72, textAlignVertical: 'top', paddingTop: 10 }]} />}
          {c.requires_proof ? (
            minor ? <Txt v="bodyS" color={colors.textTertiary}>Photo proof is off for under-18 accounts, so this challenge can’t be recorded here.</Txt> : (
              <Row gap={8}>
                <Button label={busy ? 'Uploading…' : 'Add photo proof'} icon="image" style={{ flex: 1 }} disabled={busy} onPress={() => pickProof(false)} />
                <Button label="Video" kind="secondary" disabled={busy} onPress={() => pickProof(true)} />
              </Row>
            )
          ) : (
            <Button label={busy ? 'Saving…' : c.track === 'habit' || c.track === 'workout' ? 'I did it today' : 'Mark today done'} icon="check" disabled={busy} onPress={() => record()} />
          )}
          {(c.track === 'habit' || c.track === 'workout') && <Txt v="caption" color={colors.textTertiary}>Marked verified when your {c.track} is also logged in the app today.</Txt>}
          {c.requires_proof && !!c.proof_rule && <Txt v="caption" color={colors.textTertiary}>What counts: {c.proof_rule}. Your proof is visible only to the creator and moderators.</Txt>}
        </>
      )}
      {msg && <Txt v="bodyS" color={/\.$/.test(msg) ? colors.textSecondary : colors.danger}>{msg}</Txt>}
    </Card>
  );
}
const inputStyle = { minHeight: 44, paddingHorizontal: 14, borderRadius: radius.lg, color: colors.textPrimary, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.glassBorder } as const;

/** Live leaderboard: overall, today, friends (and teams in team challenges). */
function Board({ c, me, tick }: { c: ch.ChallengeInfo; me: string; tick: number }) {
  const [scope, setScope] = useState<'overall' | 'daily' | 'friends' | 'teams'>('overall');
  const rows = useLoad(() => (scope === 'teams' ? Promise.resolve([] as ch.BoardRow[]) : ch.board(c.id, scope)), [c.id, scope, tick]);
  const teams = useLoad(() => (scope === 'teams' ? ch.teamBoard(c.id) : Promise.resolve([] as ch.TeamRow[])), [c.id, scope, tick]);
  const items = [{ id: 'overall', label: 'Overall' }, { id: 'daily', label: 'Today' }, { id: 'friends', label: 'Friends' }, ...(c.kind === 'team' ? [{ id: 'teams', label: 'Teams' }] : [])] as { id: 'overall' | 'daily' | 'friends' | 'teams'; label: string }[];
  return (
    <>
      <SectionHeader title="Leaderboard" />
      <Segmented items={items} value={scope} onChange={setScope} />
      {scope === 'teams' ? (
        teams.loading ? <Loading /> : (teams.data ?? []).length === 0 ? <Txt v="bodyS" color={colors.textTertiary}>No teams yet.</Txt> : (
          <View style={{ gap: 8 }}>
            {teams.data!.map((t) => (
              <Card key={t.team_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderColor: t.mine ? colors.accent : colors.glassBorder }}>
                <Txt v="hudM" color={t.place <= 3 ? MEDALS[t.place - 1] : colors.textSecondary} style={{ width: 24, textAlign: 'center' }}>{t.place}</Txt>
                <View style={{ flex: 1 }}><Txt v="bodyMStrong">{t.name}</Txt><Txt v="caption" color={colors.textTertiary}>{t.members} members · {t.completions} completions · streak {t.streak}</Txt></View>
                <Txt v="hudS">{t.consistency}%</Txt>
              </Card>
            ))}
            <Txt v="caption" color={colors.textTertiary}>Teams are ranked by consistency (completions per member per day), so size doesn’t decide the winner.</Txt>
          </View>
        )
      ) : rows.loading && !rows.data ? <Loading /> : (rows.data ?? []).length === 0 ? <Txt v="bodyS" color={colors.textTertiary}>{scope === 'friends' ? 'None of your friends are in this challenge yet.' : 'No one has joined yet.'}</Txt> : (
        <View style={{ gap: 8 }}>
          {rows.data!.slice(0, 100).map((r) => (
            <Pressable key={r.user_id} onPress={() => !r.is_me && router.push(`/player/${r.user_id}` as never)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: radius.lg, backgroundColor: r.is_me ? colors.accentSoft : colors.glassCard, borderWidth: 1, borderColor: r.is_me ? colors.accent : r.place <= 3 ? MEDALS[r.place - 1] : colors.glassBorder }}>
              <Txt v="hudM" color={r.place <= 3 ? MEDALS[r.place - 1] : colors.textSecondary} style={{ width: 24, textAlign: 'center' }}>{r.place}</Txt>
              <PlayerAvatar name={r.name} crest={r.crest} size={34} userId={r.user_id} hideLevel />
              <View style={{ flex: 1, gap: 2 }}>
                <Row gap={6}><Txt v="bodyMStrong" numberOfLines={1} style={{ flexShrink: 1 }}>{r.is_me ? 'You' : r.name}</Txt>{r.completed && <Icon name="crown" size={12} color={colors.accentLight} />}</Row>
                <Txt v="caption" color={colors.textTertiary}>{r.done} done · streak {r.streak}{r.team_name ? ` · ${r.team_name}` : ''}{r.today_done ? ' · done today' : ''}{!r.completed && r.next_milestone && r.next_milestone - r.done <= 2 ? ` · close to day ${r.next_milestone}` : ''}</Txt>
              </View>
              <Txt v="hudS" color={r.today_done ? colors.success : colors.textSecondary}>{r.pct}%</Txt>
            </Pressable>
          ))}
        </View>
      )}
    </>
  );
}

function Teams({ c, me, onChange }: { c: ch.ChallengeInfo; me: string; onChange: () => void }) {
  const t = useLoad(() => ch.teamBoard(c.id), [c.id]);
  const [name, setName] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const myTeam = (t.data ?? []).find((x) => x.mine);
  const team = useLoad(() => (myTeam ? ch.group(c.id, myTeam.team_id) : Promise.resolve(null)), [c.id, myTeam?.team_id]);
  if (!c.joined) return null;
  return (
    <>
      {myTeam && team.data && <SharedStreak g={team.data} title={`${myTeam.name}: shared streak`} rule={ch.ruleText(c)} />}
      {!myTeam && (
        <Card style={{ gap: 8 }}>
          <Txt v="headingS">Pick a team</Txt>
          {(t.data ?? []).map((x) => (
            <Row key={x.team_id} between>
              <Txt v="bodyM">{x.name} · {x.members} member{x.members === 1 ? '' : 's'}</Txt>
              <Pressable accessibilityRole="button" onPress={async () => { tap(); try { await ch.joinTeam(c.id, x.team_id); t.reload(); onChange(); } catch (e) { setErr((e as Error).message); } }}><Txt v="bodyS" color={colors.accent}>Join</Txt></Pressable>
            </Row>
          ))}
          <Row gap={8}>
            <TextInput maxFontSizeMultiplier={1.3} value={name} onChangeText={setName} placeholder="New team name" placeholderTextColor={colors.textTertiary} accessibilityLabel="New team name" style={[type.bodyM, inputStyle, { flex: 1 }]} />
            <Button label="Create" kind="secondary" disabled={name.trim().length < 2} onPress={async () => { try { await ch.createTeam(c.id, name.trim()); setName(''); t.reload(); onChange(); } catch (e) { setErr((e as Error).message); } }} />
          </Row>
          {err && <Txt v="bodyS" color={colors.danger}>{err}</Txt>}
        </Card>
      )}
    </>
  );
}

function InviteButton({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const friends = useLoad(fetchFriends, []);
  const [sent, setSent] = useState<string[]>([]);
  return (
    <View style={{ flex: 1 }}>
      <Button label="Invite friends" icon="users" kind="secondary" onPress={() => setOpen(!open)} />
      {open && (
        <View style={{ gap: 6, marginTop: 8 }}>
          {(friends.data ?? []).filter((f) => f.status === 'accepted').map((f) => (
            <Pressable key={f.id} disabled={sent.includes(f.id)} onPress={async () => { try { await ch.invite(id, f.id); setSent((s) => [...s, f.id]); } catch { /* shown as not sent */ } }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: radius.lg, backgroundColor: colors.glassCard }}>
              <PlayerAvatar name={f.name} size={26} userId={f.id} hideLevel /><Txt v="bodyS" style={{ flex: 1 }}>{f.name}</Txt><Txt v="caption" color={colors.textTertiary}>{sent.includes(f.id) ? 'Invited' : 'Invite'}</Txt>
            </Pressable>
          ))}
          {!(friends.data ?? []).some((f) => f.status === 'accepted') && <Txt v="caption" color={colors.textTertiary}>Add friends to invite them.</Txt>}
        </View>
      )}
    </View>
  );
}

/** Automatic announcements from this challenge (react, congratulate, comment). */
function Announcements({ id, me, tick }: { id: string; me: string; tick: number }) {
  const posts = useLoad(async () => {
    const ids = await ch.announcements(id);
    return (await Promise.all(ids.slice(0, 10).map((x) => fetchPost(Number(x)).catch(() => null)))).filter(Boolean);
  }, [id, tick]);
  if (!(posts.data ?? []).length) return null;
  return (
    <>
      <SectionHeader title="Recent achievements" />
      <View style={{ gap: 10 }}>{posts.data!.map((p) => <PostCard key={p!.id} a={p!} me={me} onChange={posts.reload} />)}</View>
    </>
  );
}
