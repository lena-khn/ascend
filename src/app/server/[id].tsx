import type { RealtimeChannel } from '@supabase/supabase-js';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionSheet, Composer, reactionIcon, REACTIONS, ReportSheet, timeOf } from '@/components/chat-ui';
import { Icon } from '@/components/icon';
import { PlayerAvatar, SignedIn } from '@/components/social';
import { Button, Card, Empty, IconButton, Row, tap, TopBar, Txt } from '@/components/ui';
import { serverById, type Server } from '@/data/servers';
import { ago, fetchRoomMembers, fetchServerInfo, isOnline, joinServer, myProfileCached, myServers, rankOfRole, report, reportServer, setServer, useLoad, type CustomServer, type RoomMember } from '@/lib/social';
import { supabase, userChannel } from '@/lib/supabase';
import { useSession } from '@/lib/sync';
import { totalXp, useApp } from '@/store/app';
import { colors, gutter, radius, tint } from '@/theme';

type RoomMsg = { id: number; community_id: string; channel: string; user_id: string; body: string; reply_to: number | null; created_at: string; edited_at: string | null; hidden?: boolean };
const NONE: RoomMsg[] = [];
type Sv = Pick<Server, 'id' | 'name' | 'icon' | 'color' | 'blurb' | 'minXp' | 'groups'>;

/** Discord-style server: channels in a drawer, live chat, online members. Public — not end-to-end encrypted. */
export default function ServerScreen() {
  const { id, guild, event } = useLocalSearchParams<{ id: string; guild?: string; event?: string }>();
  const insets = useSafeAreaInsets();
  const session = useSession();
  // Guild chats and challenge rooms reuse this screen.
  if (id?.startsWith('u-')) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bgBase, paddingTop: insets.top }}>
        {!session && <View style={{ paddingHorizontal: gutter }}><TopBar title="Server" /></View>}
        <View style={{ flex: 1, paddingHorizontal: session ? 0 : gutter }}><SignedIn>{(me) => <CustomLoader id={id} me={me} />}</SignedIn></View>
      </View>
    );
  }
  const sv: Sv | undefined = guild
    ? { id: `guild:${id}`, name: guild, icon: 'shield', color: colors.accent, blurb: 'Only your guild can see this chat.', groups: [{ name: 'Guild', channels: [{ id: 'chat', name: 'guild-chat', topic: 'Only your guild can see this' }, { id: 'missions', name: 'group-missions', topic: 'Plan team goals' }] }] }
    : event
      ? { id: `event:${id}`, name: event, icon: 'flag', color: colors.accent, blurb: 'Challenge participants only.', groups: [{ name: 'Challenge', channels: [{ id: 'discussion', name: 'discussion', topic: 'Tips, check-ins and encouragement' }, { id: 'wins', name: 'daily-wins', topic: 'Post today’s progress' }] }] }
      : serverById(id!);
  if (!sv) return <View style={{ flex: 1, backgroundColor: colors.bgBase, paddingTop: insets.top + 8, paddingHorizontal: gutter }}><Empty icon="users" title="Server not found" body="Pick one from the server list." action="All servers" onAction={() => router.replace('/servers' as never)} /></View>;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bgBase, paddingTop: insets.top }}>
      {!session && <View style={{ paddingHorizontal: gutter }}><TopBar title={sv.name} /></View>}
      <View style={{ flex: 1, paddingHorizontal: session ? 0 : gutter }}><SignedIn>{(me) => <Room me={me} server={sv} />}</SignedIn></View>
    </View>
  );
}

/** Servers people created: definition comes from the database. */
function CustomLoader({ id, me }: { id: string; me: string }) {
  const info = useLoad(() => fetchServerInfo(id), [id]);
  if (info.loading) return <ActivityIndicator color={colors.textTertiary} style={{ flex: 1 }} />;
  const c = info.data;
  if (!c) return <View style={{ padding: gutter, gap: 12 }}><TopBar title="Server" /><Empty icon="users" title="Server not available" body="It may be private, removed, or you can’t join it." action="All servers" onAction={() => router.replace('/servers' as never)} /></View>;
  const sv: Sv = { id: c.id, name: c.name, icon: (c.icon as Sv['icon']) ?? 'globe', color: c.color, blurb: c.description || 'A community server.', groups: [{ name: 'Channels', channels: c.channels.map((ch) => ({ id: ch.id, name: ch.id, topic: ch.topic || 'Chat' })) }] };
  return <Room me={me} server={sv} custom={c} onChanged={info.reload} />;
}

function Room({ me, server, custom, onChanged }: { me: string; server: Sv; custom?: CustomServer; onChanged?: () => void }) {
  const xp = useApp((s) => totalXp(s));
  const allChannels = server.groups.flatMap((g) => g.channels);
  const [channel, setChannel] = useState(allChannels[0].id);
  const [drawer, setDrawer] = useState<'channels' | 'members' | null>(null);
  const [draft, setDraft] = useState('');
  // Messages and paging state are tagged with their channel so switching channels needs no reset.
  const [store, setStore] = useState<{ ch: string; msgs: RoomMsg[]; older: 'idle' | 'loading' | 'end' }>({ ch: '', msgs: [], older: 'idle' });
  const current = store.ch === channel;
  const msgs = current ? store.msgs : NONE;
  const older = current ? store.older : 'idle';
  const loading = !current;
  const setMsgs = (f: (l: RoomMsg[]) => RoomMsg[]) => setStore((st) => ({ ...st, msgs: f(st.msgs) }));
  const setOlder = (o: 'idle' | 'loading' | 'end') => setStore((st) => ({ ...st, older: o }));
  const known = useRef(new Set<string>());
  const [names, setNames] = useState<Record<string, { name: string; username: string | null }>>({});
  const [reactions, setReactions] = useState<{ message_id: number; user_id: string; emoji: string }[]>([]);
  const [reply, setReply] = useState<RoomMsg | null>(null);
  const [editing, setEditing] = useState<RoomMsg | null>(null);
  const [menu, setMenu] = useState<RoomMsg | null>(null);
  const [reporting, setReporting] = useState<RoomMsg | null>(null);
  const [online, setOnline] = useState<Record<string, { name: string }>>({});
  const [err, setErr] = useState<string | null>(null);
  const joined = useLoad(() => myServers(me), [me]);
  const members = useLoad(() => fetchRoomMembers(server.id), [server.id]);
  const isPrivateRoom = server.id.startsWith('guild:') || server.id.startsWith('event:');
  const member = isPrivateRoom || (custom ? !!custom.my_role : (joined.data ?? []).includes(server.id));
  const myRank = rankOfRole(custom?.my_role);
  const [joinNote, setJoinNote] = useState<string | null>(null);
  const [reportingServer, setReportingServer] = useState(false);
  const locked = (server.minXp ?? 0) > xp;
  const ch = allChannels.find((c) => c.id === channel)!;
  const presence = useRef<RealtimeChannel | null>(null);

  async function learnNames(ids: string[]) {
    const missing = [...new Set([...ids, me])].filter((x) => !known.current.has(x));
    if (!missing.length || !supabase) return;
    missing.forEach((x) => known.current.add(x));
    const { data } = await supabase.from('profiles').select('id, name, username').in('id', missing);
    setNames((n) => ({ ...n, ...Object.fromEntries((data ?? []).map((p) => [p.id, { name: p.name || 'Player', username: p.username }])) }));
  }
  async function loadReactions(list: RoomMsg[]) {
    if (!supabase || !list.length) return;
    const { data } = await supabase.from('community_reactions').select('message_id, user_id, emoji').in('message_id', list.slice(0, 100).map((m) => m.id));
    setReactions((data ?? []) as typeof reactions);
  }
  async function page(ch: string, before?: string) {
    if (!supabase) return [];
    let q = supabase.from('community_messages').select('id, community_id, channel, user_id, body, reply_to, created_at, edited_at').eq('community_id', server.id).eq('channel', ch).order('created_at', { ascending: false }).limit(40);
    if (before) q = q.lt('created_at', before);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return (data ?? []) as RoomMsg[];
  }

  // Messages for the current channel + live inserts/edits/deletes.
  useEffect(() => {
    if (!supabase || locked) return;
    const client = supabase;
    let alive = true;
    page(channel).then((m) => { if (!alive) return; setStore({ ch: channel, msgs: m, older: m.length < 40 ? 'end' : 'idle' }); learnNames(m.map((x) => x.user_id)); loadReactions(m); })
      .catch((e: Error) => { if (alive) { setErr(e.message); setStore({ ch: channel, msgs: [], older: 'end' }); } });
    const rows = userChannel(me, `room:${server.id}:${channel}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'community_messages', filter: `community_id=eq.${server.id}` }, (p) => {
        const m = p.new as RoomMsg; if (m.channel !== channel || m.hidden) return;
        setMsgs((l) => (l.some((x) => x.id === m.id) ? l : [m, ...l])); learnNames([m.user_id]);
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'community_messages', filter: `community_id=eq.${server.id}` }, (p) => {
        const m = p.new as RoomMsg; setMsgs((l) => (m.hidden ? l.filter((x) => x.id !== m.id) : l.map((x) => (x.id === m.id ? m : x))));
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'community_messages' }, (p) => { const id = (p.old as { id: number }).id; setMsgs((l) => l.filter((x) => x.id !== id)); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'community_reactions' }, () => setMsgs((l) => { loadReactions(l); return l; }))
      .subscribe();
    return () => { alive = false; client.removeChannel(rows); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [server.id, channel, locked]);

  // Who's here right now (private presence topic; people who hide online status don't announce themselves).
  useEffect(() => {
    if (!supabase || locked) return;
    const client = supabase;
    let topic: RealtimeChannel | null = null;
    (async () => {
      const prof = await myProfileCached();
      await client.realtime.setAuth();
      topic = client.channel(`room:${server.id}`, { config: { private: true, presence: { key: me } } });
      topic.on('presence', { event: 'sync' }, () => {
        const st = topic!.presenceState<{ name: string }>();
        setOnline(Object.fromEntries(Object.entries(st).map(([k, v]) => [k, { name: v[0]?.name ?? 'Player' }])));
      }).subscribe(async (status) => {
        if (status === 'SUBSCRIBED' && prof?.show_online !== false) await topic!.track({ name: prof?.name ?? '' });
      });
      presence.current = topic;
    })();
    return () => { if (topic) client.removeChannel(topic); };
  }, [server.id, me, locked]);

  const loadOlder = async () => {
    if (older !== 'idle' || !msgs.length) return;
    setOlder('loading');
    try { const more = await page(channel, msgs[msgs.length - 1].created_at); setMsgs((l) => [...l, ...more]); learnNames(more.map((x) => x.user_id)); setOlder(more.length < 40 ? 'end' : 'idle'); } catch { setOlder('idle'); }
  };

  const send = async () => {
    const b = draft.trim();
    if (!b || !supabase) return;
    setErr(null);
    if (editing) {
      const { error } = await supabase.from('community_messages').update({ body: b }).eq('id', editing.id);
      if (error) { setErr(error.message); return; }
      setMsgs((l) => l.map((x) => (x.id === editing.id ? { ...x, body: b, edited_at: new Date().toISOString() } : x)));
      setEditing(null); setDraft(''); return;
    }
    const { error } = await supabase.from('community_messages').insert({ community_id: server.id, channel, body: b, user_id: me, reply_to: reply?.id ?? null });
    if (error) { setErr(/row-level/.test(error.message) ? 'You can’t post here.' : error.message); return; }
    setDraft(''); setReply(null);
  };
  const toggleReaction = async (m: RoomMsg, e: string) => {
    if (!supabase) return;
    const mine = reactions.some((r) => r.message_id === m.id && r.user_id === me && r.emoji === e);
    if (mine) await supabase.from('community_reactions').delete().eq('message_id', m.id).eq('user_id', me).eq('emoji', e);
    else await supabase.from('community_reactions').insert({ message_id: m.id, user_id: me, emoji: e });
    loadReactions(msgs);
  };

  const byId = useMemo(() => new Map(msgs.map((m) => [m.id, m])), [msgs]);
  // Emoji counts per message, computed once per reactions change rather than per row per render.
  const countsBy = useMemo(() => {
    const by = new Map<number, Record<string, number>>();
    for (const r of reactions) { const c = by.get(r.message_id) ?? {}; c[r.emoji] = (c[r.emoji] ?? 0) + 1; by.set(r.message_id, c); }
    return by;
  }, [reactions]);
  const nameOf = (u: string) => (u === me ? 'You' : names[u]?.name ?? 'Player');
  const onlineCount = Object.keys(online).length;

  if (locked) return <View style={{ padding: gutter }}><Header server={server} ch={ch} onlineCount={0} onChannels={() => {}} onMembers={() => {}} /><Empty icon="lock" title={`Unlocks at ${(server.minXp ?? 0).toLocaleString('en-US')} XP`} body={`You have ${xp.toLocaleString('en-US')} XP. Keep going — it opens on its own.`} /></View>;

  return (
    <View style={{ flex: 1 }}>
      <Header server={server} ch={ch} onlineCount={onlineCount} onChannels={() => setDrawer('channels')} onMembers={() => setDrawer('members')} />
      {loading ? <ActivityIndicator color={colors.textTertiary} style={{ flex: 1 }} /> : (
        <FlatList
          inverted
          data={msgs}
          keyExtractor={(m) => String(m.id)}
          contentContainerStyle={{ paddingHorizontal: 14, paddingVertical: 12, gap: 14 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          onEndReached={loadOlder}
          onEndReachedThreshold={0.3}
          ListFooterComponent={older === "loading" ? <ActivityIndicator color={colors.textTertiary} /> : older !== "end" ? undefined : (
            <View style={{ gap: 6, paddingBottom: 12 }}>
              <Txt v="headingM">Welcome to #{ch.name}</Txt>
              <Txt v="bodyS" color={colors.textSecondary}>{ch.topic}. Be kind: no humiliation, no body-shaming, no medical or financial advice. This channel is public to members and is not end-to-end encrypted.</Txt>
            </View>
          )}
          renderItem={({ item: m }) => {
            const parent = m.reply_to ? byId.get(m.reply_to) : null;
            const rs = Object.entries(countsBy.get(m.id) ?? {});
            const mentionsMe = !!names[me]?.username && m.body.toLowerCase().includes(`@${names[me]!.username}`);
            return (
              <Pressable onLongPress={() => { tap(); setMenu(m); }} delayLongPress={280} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', padding: mentionsMe ? 6 : 0, borderRadius: radius.md, backgroundColor: mentionsMe ? colors.accentSoft : 'transparent' }}>
                <Pressable accessibilityLabel={`${nameOf(m.user_id)}'s profile`} onPress={() => m.user_id !== me && router.push(`/player/${m.user_id}` as never)}><PlayerAvatar name={nameOf(m.user_id)} size={34} active={online[m.user_id] ? new Date().toISOString() : null} hideLevel userId={m.user_id} /></Pressable>
                <View style={{ flex: 1, gap: 3 }}>
                  {parent && <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>↪ {nameOf(parent.user_id)}: {parent.body}</Txt>}
                  <Row gap={6}><Txt v="bodyMStrong" color={m.user_id === me ? colors.accentLight : colors.textPrimary}>{nameOf(m.user_id)}</Txt><Txt v="caption" color={colors.textTertiary}>{timeOf(m.created_at)}{m.edited_at ? ' · edited' : ''}</Txt></Row>
                  <Txt v="bodyM" selectable>{m.body}</Txt>
                  {rs.length > 0 && (
                    <Row gap={4} style={{ flexWrap: 'wrap' }}>
                      {rs.map(([e, n]) => (
                        <Pressable key={e} onPress={() => toggleReaction(m, e)} style={{ flexDirection: 'row', gap: 3, alignItems: 'center', paddingHorizontal: 7, height: 22, borderRadius: 11, borderWidth: 1, borderColor: reactions.some((r) => r.message_id === m.id && r.user_id === me && r.emoji === e) ? colors.accent : colors.glassBorder, backgroundColor: colors.bgElevated }}>
                          <Icon name={reactionIcon(e)} size={12} color={colors.textSecondary} /><Txt v="caption" color={colors.textSecondary}>{n}</Txt>
                        </Pressable>
                      ))}
                    </Row>
                  )}
                </View>
              </Pressable>
            );
          }}
        />
      )}
      {err && <Txt v="bodyS" color={colors.danger} center style={{ paddingHorizontal: gutter }}>{err}</Txt>}
      {member ? (
        <Composer value={draft} onChange={setDraft} onSend={send} placeholder={editing ? 'Edit message' : `Message #${ch.name}`}
          context={editing ? 'Editing message' : reply ? `Replying to ${nameOf(reply.user_id)}: ${reply.body}` : null} onCancelContext={() => { setReply(null); setEditing(null); setDraft(''); }} />
      ) : (
        <Card style={{ margin: 12 }}>
          <Txt v="bodyS" color={colors.textSecondary}>{server.blurb} Joining is free for everyone.</Txt>
          {custom?.visibility === 'private' && <Txt v="bodyS" color={colors.textTertiary}>Private server — admins approve new members.</Txt>}
          {joinNote && <Txt v="bodyS" color={colors.textSecondary}>{joinNote}</Txt>}
          <Button label={custom?.visibility === 'private' ? 'Request to join' : 'Join server'} disabled={!!joinNote} onPress={async () => {
            try {
              if (custom) { const r = await joinServer(server.id); if (r === 'requested') { setJoinNote('Request sent. You’ll get a notification when you’re in.'); return; } onChanged?.(); }
              else await setServer(me, server.id, true);
              joined.reload(); members.reload();
            } catch (e) { setErr((e as Error).message); }
          }} />
        </Card>
      )}

      {/* Channels drawer */}
      <Drawer visible={drawer === 'channels'} onClose={() => setDrawer(null)} title={server.name}>
        {server.groups.map((g) => (
          <View key={g.name} style={{ gap: 2, marginBottom: 10 }}>
            <Txt v="caption" color={colors.textTertiary}>{g.name}</Txt>
            {g.channels.map((c) => (
              <Pressable key={`${g.name}-${c.id}`} accessibilityRole="button" accessibilityState={{ selected: channel === c.id }} onPress={() => { tap(); setChannel(c.id); setReply(null); setEditing(null); setDrawer(null); }} style={{ paddingVertical: 10, paddingHorizontal: 10, borderRadius: radius.sm, backgroundColor: channel === c.id ? colors.accentSoft : 'transparent' }}>
                <Txt v="bodyM" color={channel === c.id ? colors.textPrimary : colors.textSecondary}># {c.name}</Txt>
                <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{c.topic}</Txt>
              </Pressable>
            ))}
          </View>
        ))}
        {custom && myRank >= 3 && <Button label={`Server settings${custom.pending ? ` · ${custom.pending} request${custom.pending > 1 ? 's' : ''}` : ''}`} kind="secondary" icon="settings" onPress={() => { setDrawer(null); router.push(`/server-settings/${server.id}` as never); }} />}
        {member && !isPrivateRoom && <Button label={custom?.my_role === 'owner' ? 'Leave (ownership passes on)' : 'Leave server'} kind="ghost" onPress={async () => { await setServer(me, server.id, false); joined.reload(); setDrawer(null); if (custom) router.replace('/servers' as never); }} />}
        {custom && custom.my_role !== 'owner' && <Button label="Report server" kind="ghost" onPress={() => { setDrawer(null); setReportingServer(true); }} />}
      </Drawer>

      {/* Members drawer */}
      <Drawer visible={drawer === 'members'} onClose={() => setDrawer(null)} title={`Members · ${members.data?.length ?? 0}`}>
        <MemberList list={members.data ?? []} online={online} me={me} />
      </Drawer>

      <ActionSheet visible={!!menu} onClose={() => setMenu(null)} title={menu?.body}
        header={menu ? <Row gap={6} style={{ justifyContent: 'space-around', paddingBottom: 8 }}>{REACTIONS.map(({ id: k, icon, label }) => <Pressable key={k} accessibilityLabel={`React: ${label}`} onPress={() => { const m = menu; setMenu(null); toggleReaction(m, k); }} style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgElevated }}><Icon name={icon} size={20} color={colors.textSecondary} /></Pressable>)}</Row> : null}
        actions={menu ? [
          ...(member ? [{ icon: 'message' as const, label: 'Reply', onPress: () => { setEditing(null); setReply(menu); } }] : []),
          ...(menu.user_id === me ? [{ icon: 'edit' as const, label: 'Edit', onPress: () => { setReply(null); setEditing(menu); setDraft(menu.body); } }, { icon: 'x' as const, label: 'Delete', danger: true, onPress: async () => { await supabase?.from('community_messages').delete().eq('id', menu.id); setMsgs((l) => l.filter((x) => x.id !== menu.id)); } }]
            : [{ icon: 'user' as const, label: 'View profile', onPress: () => router.push(`/player/${menu.user_id}` as never) },
              ...(myRank >= 2 ? [{ icon: 'x' as const, label: 'Delete (moderator)', danger: true, onPress: async () => { await supabase?.from('community_messages').delete().eq('id', menu.id); setMsgs((l) => l.filter((x) => x.id !== menu.id)); } }] : []),
              { icon: 'ban' as const, label: 'Report message', danger: true, onPress: () => setReporting(menu) }]),
        ] : []} />
      <ReportSheet visible={reportingServer} onClose={() => setReportingServer(false)} onSubmit={(reason) => reportServer(server.id, reason) as Promise<void>} />
      <ReportSheet visible={!!reporting} onClose={() => setReporting(null)} onSubmit={(reason) => report('room_message', reporting!.id, null, reason) as Promise<void>} />
    </View>
  );
}

function Header({ server, ch, onlineCount, onChannels, onMembers }: { server: Sv; ch: { name: string; topic: string }; onlineCount: number; onChannels: () => void; onMembers: () => void }) {
  return (
    <Row gap={10} style={{ paddingHorizontal: 12, height: 60, borderBottomWidth: 1, borderBottomColor: colors.glassBorder }}>
      <IconButton icon="chevL" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/servers' as never))} />
      <Pressable accessibilityRole="button" accessibilityLabel="Switch channel" onPress={onChannels} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: tint(server.color.length === 7 ? server.color : '#FFFFFF', 0.2), alignItems: 'center', justifyContent: 'center' }}><Icon name={server.icon} size={17} color={server.color} /></View>
        <View style={{ flex: 1 }}>
          <Row gap={4}><Txt v="headingS" numberOfLines={1} style={{ flexShrink: 1 }}># {ch.name}</Txt><Icon name="chevD" size={14} color={colors.textTertiary} /></Row>
          <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{server.name}</Txt>
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Members, ${onlineCount} online`} onPress={onMembers} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, height: 34, borderRadius: radius.pill, backgroundColor: colors.bgElevated }}>
        <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#3DDC97' }} /><Txt v="caption" color={colors.textSecondary}>{onlineCount}</Txt><Icon name="users" size={15} color={colors.textSecondary} />
      </Pressable>
    </Row>
  );
}

function MemberList({ list, online, me }: { list: RoomMember[]; online: Record<string, { name: string }>; me: string }) {
  const on = list.filter((m) => online[m.user_id] || isOnline(m.last_active));
  const off = list.filter((m) => !on.includes(m));
  const row = (m: RoomMember, live: boolean) => (
    <Pressable key={m.user_id} onPress={() => m.user_id !== me && router.push(`/player/${m.user_id}` as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7, opacity: live ? 1 : 0.6 }}>
      <PlayerAvatar name={m.name} crest={m.crest} size={32} active={live ? new Date().toISOString() : null} hideLevel userId={m.user_id} />
      <View style={{ flex: 1 }}><Txt v="bodyMStrong" numberOfLines={1}>{m.user_id === me ? 'You' : m.name}</Txt>{!live && m.last_active ? <Txt v="caption" color={colors.textTertiary}>{ago(m.last_active)} ago</Txt> : null}</View>
      {m.role !== 'member' && <Txt v="caption" color={colors.accentLight}>{m.role[0].toUpperCase() + m.role.slice(1)}</Txt>}
    </Pressable>
  );
  return (
    <>
      <Txt v="caption" color={colors.textTertiary}>ONLINE — {on.length}</Txt>
      {on.map((m) => row(m, true))}
      <Txt v="caption" color={colors.textTertiary} style={{ marginTop: 10 }}>MEMBERS — {off.length}</Txt>
      {off.map((m) => row(m, false))}
      {list.length === 0 && <Txt v="bodyS" color={colors.textTertiary}>No members yet.</Txt>}
    </>
  );
}

function Drawer({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' }}>
        <Pressable onPress={() => {}} style={{ maxHeight: '80%', backgroundColor: colors.bgSurface, borderTopLeftRadius: radius.xxl, borderTopRightRadius: radius.xxl, borderWidth: 1, borderColor: colors.glassBorder }}>
          <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, marginTop: 10 }} />
          <Txt v="headingM" style={{ paddingHorizontal: 20, paddingTop: 12 }}>{title}</Txt>
          <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 20 }}>{children}</ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
