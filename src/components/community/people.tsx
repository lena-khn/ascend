import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Loading, PlayerAvatar, Segmented } from '@/components/social';
import { Card, Input, Row, tap, Txt } from '@/components/ui';
import { sendTo } from '@/lib/chat';
import { addFriend, ago, fetchBoard, fetchFriends, findPlayers, isOnline, respondFriend, useLoad } from '@/lib/social';
import { lastDays } from '@/lib/dates';
import { track } from '@/lib/telemetry';
import { useApp } from '@/store/app';
import { colors, radius } from '@/theme';

/** Friends, requests and member search. */
export function People({ me, initialTab = 'friends', tab: shown }: { me: string; initialTab?: 'friends' | 'requests' | 'find'; /** Set by a parent that shows its own selector (Community → Discover). */ tab?: 'friends' | 'requests' | 'find' }) {
  const [own, setTab] = useState<'friends' | 'requests' | 'find'>(initialTab);
  const tab = shown ?? own;
  const [q, setQ] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const f = useLoad(fetchFriends, [me]);
  const found = useLoad(() => (q.trim().length >= 2 ? findPlayers(q) : Promise.resolve([])), [q]);
  // One event per visit when a search returns, with whether it found anyone (never the words typed).
  const searched = useRef(false);
  useEffect(() => { if (!searched.current && q.trim().length >= 2 && found.data) { searched.current = true; track('discover_search', { results: found.data.length }); } }, [q, found.data]);
  // Real suggestions while the search is empty: members active in rankings this week.
  const active = useLoad(() => (tab === 'find' ? fetchBoard('global', 'week', 20) : Promise.resolve([])), [tab]);
  const myWeek = useApp((s) => s.xp.filter((e) => lastDays(7).includes(e.date) && e.source !== 'reflection' && e.source !== 'reset').reduce((a, e) => a + e.amount, 0));
  const friends = (f.data ?? []).filter((x) => x.status === 'accepted').sort((a, b) => Number(b.partner) - Number(a.partner) || b.week_xp - a.week_xp);
  const incoming = (f.data ?? []).filter((x) => x.status === 'pending' && x.incoming);
  const sent = (f.data ?? []).filter((x) => x.status === 'pending' && !x.incoming);
  const cheer = async (id: string, name: string) => {
    try { await sendTo(me, id, { t: 'text', b: `Keep going, ${name}. Proud of your progress this week.` }); setNote(`Encouragement sent to ${name} (encrypted).`); } catch (e) { setNote((e as Error).message); }
  };

  return (
    <>
      {!shown && <Segmented items={[{ id: 'friends', label: `Friends ${friends.length || ''}` }, { id: 'requests', label: `Requests ${incoming.length || ''}` }, { id: 'find', label: 'Add' }] as const} value={tab} onChange={setTab} />}
      {note && <Txt v="bodyS" color={colors.textSecondary} center>{note}</Txt>}
      {f.loading ? <Loading /> : f.error ? <Loading error={f.error} /> : null}

      {tab === 'friends' && !f.loading && (
        friends.length === 0 ? <Card style={{ alignItems: 'center', gap: 6 }}><Txt v="headingS">No friends yet</Txt><Txt v="bodyS" color={colors.textSecondary} center>Find people by username, or add players from the rankings.</Txt></Card> : (
          <View style={{ gap: 8 }}>
            <Txt v="caption" color={colors.textTertiary}>This week: you {myWeek.toLocaleString('en-US')} XP</Txt>
            {friends.map((x) => (
              <Pressable key={x.id} onPress={() => router.push(`/player/${x.id}` as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: x.partner ? colors.accent : colors.glassBorder }}>
                <PlayerAvatar name={x.name} crest={x.crest} size={42} active={x.last_active} userId={x.id} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Row gap={6}><Txt v="bodyMStrong">{x.name || 'Player'}</Txt>{x.partner && <Txt v="caption" color={colors.accentLight}>PARTNER</Txt>}</Row>
                  <Txt v="caption" color={colors.textTertiary}>{x.week_xp.toLocaleString('en-US')} XP this week · {x.week_xp > myWeek ? `${(x.week_xp - myWeek).toLocaleString('en-US')} ahead of you` : x.week_xp < myWeek ? 'you’re ahead' : 'tied'}{isOnline(x.last_active) ? ' · online' : x.last_active ? ` · ${ago(x.last_active)}` : ''}</Txt>
                </View>
                <Pressable hitSlop={8} accessibilityLabel={`Encourage ${x.name}`} onPress={() => { tap(); cheer(x.id, x.name || 'friend'); }}><Icon name="flame" size={20} color={colors.accentLight} /></Pressable>
              </Pressable>
            ))}
          </View>
        )
      )}

      {tab === 'requests' && !f.loading && (
        <View style={{ gap: 8 }}>
          {incoming.length === 0 && sent.length === 0 && <Txt v="bodyS" color={colors.textTertiary} center>No pending requests.</Txt>}
          {incoming.map((x) => (
            <Card key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <PlayerAvatar name={x.name} crest={x.crest} size={40} userId={x.id} />
              <Txt v="bodyMStrong" style={{ flex: 1 }}>{x.name || 'Player'}</Txt>
              <Pressable onPress={async () => { await respondFriend(x.id, true); f.reload(); }} style={{ paddingHorizontal: 14, height: 34, borderRadius: radius.pill, backgroundColor: colors.accent, justifyContent: 'center' }}><Txt v="bodyS" color={colors.textOnAccent}>Accept</Txt></Pressable>
              <Pressable onPress={async () => { await respondFriend(x.id, false); f.reload(); }}><Icon name="x" size={18} color={colors.textTertiary} /></Pressable>
            </Card>
          ))}
          {sent.map((x) => <Card key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><PlayerAvatar name={x.name} size={36} /><Txt v="bodyM" style={{ flex: 1 }}>{x.name || 'Player'}</Txt><Txt v="caption" color={colors.textTertiary}>SENT</Txt></Card>)}
        </View>
      )}

      {tab === 'find' && (
        <>
          <Input label="Search by username or name" value={q} onChangeText={setQ} placeholder="e.g. sam_lifts" />
          <View style={{ gap: 8 }}>
            {(found.data ?? []).map((p) => (
              <Card key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Pressable onPress={() => router.push(`/player/${p.id}` as never)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <PlayerAvatar name={p.name} crest={p.crest} size={40} userId={p.id} />
                  <View><Txt v="bodyMStrong">{p.name || 'Player'}</Txt>{(p.username || (p.crest?.streak ?? 0) > 0) && <Txt v="caption" color={colors.textTertiary}>{[p.username ? `@${p.username}` : null, (p.crest?.streak ?? 0) > 0 ? `🔥 ${p.crest!.streak}-day streak` : null].filter(Boolean).join(' · ')}</Txt>}</View>
                </Pressable>
                <Pressable onPress={async () => { try { setNote((await addFriend(p.id)) === 'friends' ? 'You are now friends.' : 'Request sent.'); f.reload(); } catch (e) { setNote((e as Error).message); } }} style={{ paddingHorizontal: 14, height: 34, borderRadius: radius.pill, backgroundColor: colors.accent, justifyContent: 'center' }}>
                  <Txt v="bodyS" color={colors.textOnAccent}>Add</Txt>
                </Pressable>
              </Card>
            ))}
            {q.trim().length >= 2 && !found.loading && !found.data?.length && <Txt v="bodyS" color={colors.textTertiary} center>No players found.</Txt>}
            {q.trim().length < 2 && (() => {
              const known = new Set([me, ...(f.data ?? []).map((x) => x.id)]);
              const sugg = (active.data ?? []).filter((r) => !known.has(r.user_id)).slice(0, 8);
              if (active.loading) return <Loading />;
              if (!sugg.length) return <Txt v="bodyS" color={colors.textTertiary} center>Type at least 2 letters of a name or @username.</Txt>;
              return (
                <>
                  <Txt v="caption" color={colors.textTertiary}>ACTIVE THIS WEEK</Txt>
                  {sugg.map((r) => (
                    <Card key={r.user_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                      <Pressable onPress={() => router.push(`/player/${r.user_id}` as never)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                        <PlayerAvatar name={r.name} crest={r.crest} size={40} userId={r.user_id} />
                        <View style={{ flex: 1 }}><Txt v="bodyMStrong" numberOfLines={1}>{r.name || 'Player'}</Txt><Txt v="caption" color={colors.textTertiary}>{r.xp.toLocaleString('en-US')} XP this week</Txt></View>
                      </Pressable>
                      <Pressable accessibilityLabel={`Add ${r.name}`} onPress={async () => { try { setNote((await addFriend(r.user_id)) === 'friends' ? 'You are now friends.' : `Request sent to ${r.name}.`); f.reload(); } catch (e) { setNote((e as Error).message); } }} style={{ paddingHorizontal: 14, height: 34, borderRadius: radius.pill, backgroundColor: colors.accent, justifyContent: 'center' }}>
                        <Txt v="bodyS" color={colors.textOnAccent}>Add</Txt>
                      </Pressable>
                    </Card>
                  ))}
                </>
              );
            })()}
          </View>
        </>
      )}
    </>
  );
}
