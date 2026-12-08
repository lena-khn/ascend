import type { RealtimeChannel } from '@supabase/supabase-js';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionSheet, Composer, dayLabel, reactionIcon, REACTIONS, ReportSheet, timeOf } from '@/components/chat-ui';
import { Icon, type IconName } from '@/components/icon';
import { ask, Sheet } from '@/components/sheet';
import { PlayerAvatar, SignedIn } from '@/components/social';
import { Button, Empty, IconButton, success, tap, TopBar, Txt } from '@/components/ui';
import { serverById, type Server } from '@/data/servers';
import * as ch from '@/lib/challenges';
import {
  ago, fetchRoomMembers, fetchRoomOverview, fetchServerInfo, isOnline, joinServer, myProfileCached, myServers, rankOfRole, report, reportServer, setServer, useLoad,
  type CustomServer, type RoomMember, type RoomOverview,
} from '@/lib/social';
import { useAuth } from '@/lib/session';
import { supabase, userChannel } from '@/lib/supabase';
import { useSession } from '@/lib/sync';
import { totalXp, useApp } from '@/store/app';
import { colors, gutter, radius, tint, type } from '@/theme';

type Kind = 'text' | 'intro' | 'win' | 'cheer' | 'announcement';
type RoomMsg = { id: number; community_id: string; channel: string; user_id: string; body: string; reply_to: number | null; created_at: string; edited_at: string | null; hidden?: boolean; kind?: Kind; data?: Record<string, unknown> };
type Sv = Pick<Server, 'id' | 'name' | 'icon' | 'color' | 'blurb' | 'minXp' | 'groups'>;
type Tab = 'overview' | 'chat' | 'members' | 'challenges' | 'about';
const NONE: RoomMsg[] = [];
/** Your own bubbles: deep steel, as in direct messages. */
const MINE = '#17233A';
const COLS = 'id, community_id, channel, user_id, body, reply_to, created_at, edited_at';
/** Set false once if the server is older than the intro/win/announcement migration. */
let kindsSupported = true;

// Which challenges fit which group (by the challenge directory's categories).
const CHALLENGE_CATEGORY: Record<string, string> = {
  fitness: 'fitness', gym: 'fitness', calisthenics: 'calisthenics', discipline: 'discipline', 'winter-arc': 'discipline', advanced: 'discipline',
  intelligence: 'reading', productivity: 'productivity', business: 'productivity', confidence: 'mindset', spiritual: 'mindset', appearance: 'health', beginners: 'beginner',
};
const STARTERS = ['What’s one small win from this week?', 'What are you working on right now?', 'What helps you stay consistent on hard days?', 'Who here wants an accountability partner?'];
const GUIDELINES: [IconName, string, string][] = [
  ['heart', 'Lift people up', 'Encourage, don’t judge. No bullying, body-shaming or hate.'],
  ['shield', 'Keep it safe', 'No medical, legal or financial advice as fact. No dangerous challenges.'],
  ['ban', 'No spam', 'No ads, links to sell things, or asking for money or personal details.'],
  ['lock', 'Respect privacy', 'Share your own journey only. Never post someone else’s photos or chats.'],
];
const color7 = (c: string) => (c.length === 7 ? c : '#FFFFFF');
const firstName = (n: string) => n.split(' ')[0] || n;

/** A group: welcome page, chat, members, challenges and info. Not end-to-end encrypted (members and moderators can read it). */
export default function ServerScreen() {
  const { id, guild, event } = useLocalSearchParams<{ id: string; guild?: string; event?: string }>();
  const insets = useSafeAreaInsets();
  const session = useSession();
  // Member-made groups come from the database; guild chats and challenge rooms reuse this screen.
  if (id?.startsWith('u-')) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bgBase, paddingTop: insets.top }}>
        {!session && <View style={{ paddingHorizontal: gutter }}><TopBar title="Group" /></View>}
        <View style={{ flex: 1, paddingHorizontal: session ? 0 : gutter }}><SignedIn>{(me) => <CustomLoader id={id} me={me} />}</SignedIn></View>
      </View>
    );
  }
  const sv: Sv | undefined = guild
    ? { id: `guild:${id}`, name: guild, icon: 'shield', color: colors.steel, blurb: 'Only your guild can see this chat.', groups: [{ name: 'Guild', channels: [{ id: 'chat', name: 'Chat', topic: 'Only your guild can see this' }, { id: 'missions', name: 'Team goals', topic: 'Plan team goals' }] }] }
    : event
      ? { id: `event:${id}`, name: event, icon: 'flag', color: colors.steel, blurb: 'Challenge participants only.', groups: [{ name: 'Challenge', channels: [{ id: 'discussion', name: 'Discussion', topic: 'Tips, check-ins and encouragement' }, { id: 'wins', name: 'Daily wins', topic: 'Post today’s progress' }] }] }
      : serverById(id!);
  if (!sv) return <View style={{ flex: 1, backgroundColor: colors.bgBase, paddingTop: insets.top + 8, paddingHorizontal: gutter }}><Empty icon="users" title="Group not found" body="It may have been removed. Find another one in Discover." action="Find groups" onAction={() => router.replace('/community?s=discover&v=groups' as never)} /></View>;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bgBase, paddingTop: insets.top }}>
      {!session && <View style={{ paddingHorizontal: gutter }}><TopBar title={sv.name} /></View>}
      <View style={{ flex: 1, paddingHorizontal: session ? 0 : gutter }}><SignedIn>{(me) => <Room me={me} server={sv} room={guild ? 'guild' : event ? 'event' : 'server'} />}</SignedIn></View>
    </View>
  );
}

function CustomLoader({ id, me }: { id: string; me: string }) {
  const info = useLoad(() => fetchServerInfo(id), [id]);
  if (info.loading) return <ActivityIndicator color={colors.textTertiary} style={{ flex: 1 }} />;
  const c = info.data;
  if (!c) return <View style={{ padding: gutter, gap: 12 }}><TopBar title="Group" /><Empty icon="users" title="This group isn’t available" body="It may be private, removed, or you can’t join it." action="Find groups" onAction={() => router.replace('/community?s=discover&v=groups' as never)} /></View>;
  const sv: Sv = { id: c.id, name: c.name, icon: (c.icon as Sv['icon']) ?? 'globe', color: c.color, blurb: c.description || 'A community group.', groups: [{ name: 'Topics', channels: c.channels.map((x) => ({ id: x.id, name: x.id, topic: x.topic || 'Chat' })) }] };
  return <Room me={me} server={sv} custom={c} onChanged={info.reload} room="server" />;
}

// =====================================================================================================
function Room({ me, server, custom, onChanged, room }: { me: string; server: Sv; custom?: CustomServer; onChanged?: () => void; room: 'server' | 'guild' | 'event' }) {
  const xp = useApp((s) => totalXp(s));
  const auth = useAuth();
  const myName = auth.profile?.name || 'You';
  const joined = useLoad(() => myServers(me), [me]);
  const members = useLoad(() => fetchRoomMembers(server.id), [server.id]);
  const overview = useLoad(() => (room === 'server' ? fetchRoomOverview(server.id).catch(() => null) : Promise.resolve(null)), [server.id]);
  const isPrivateRoom = room !== 'server';
  const member = isPrivateRoom || (custom ? !!custom.my_role : (joined.data ?? []).includes(server.id));
  const myRank = rankOfRole(custom?.my_role);
  const locked = (server.minXp ?? 0) > xp;
  const tabs: Tab[] = room === 'server' ? ['overview', 'chat', 'members', 'challenges', 'about'] : ['chat', 'members'];
  const [tab, setTab] = useState<Tab | null>(null);
  // Members land in the chat; visitors on the welcome page.
  const shown: Tab = tab ?? (room !== 'server' ? 'chat' : joined.loading && !custom ? 'overview' : member ? 'chat' : 'overview');
  const [draft, setDraft] = useState('');
  const [channel, setChannel] = useState(server.groups[0].channels[0].id);
  const [online, setOnline] = useState<Record<string, { name: string }>>({});
  const [typing, setTyping] = useState<Record<string, { name: string; at: number }>>({});
  const [joinNote, setJoinNote] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const topic = useRef<RealtimeChannel | null>(null);
  const prefs = useLoad(myProfileCached, []);

  // Who's here right now, and who's typing (private topic; people who hide online status don't announce themselves).
  useEffect(() => {
    if (!supabase || locked) return;
    const client = supabase;
    let t: RealtimeChannel | null = null;
    let alive = true;
    (async () => {
      const prof = await myProfileCached();
      await client.realtime.setAuth();
      if (!alive) return;
      t = client.channel(`room:${server.id}`, { config: { private: true, presence: { key: me }, broadcast: { self: false } } });
      t.on('presence', { event: 'sync' }, () => {
        const st = t!.presenceState<{ name: string }>();
        setOnline(Object.fromEntries(Object.entries(st).map(([k, v]) => [k, { name: v[0]?.name ?? 'Member' }])));
      }).on('broadcast', { event: 'typing' }, (p) => {
        const x = p.payload as { u: string; n: string; on: boolean };
        if (!x?.u || x.u === me) return;
        setTyping((m) => { const n = { ...m }; if (x.on) n[x.u] = { name: x.n || 'Someone', at: Date.now() }; else delete n[x.u]; return n; });
      }).subscribe(async (status) => {
        if (status === 'SUBSCRIBED' && prof?.show_online !== false) await t!.track({ name: prof?.name ?? '' });
      });
      topic.current = t;
    })();
    const tick = setInterval(() => setTyping((m) => { const live = Object.entries(m).filter(([, v]) => Date.now() - v.at < 6000); return live.length === Object.keys(m).length ? m : Object.fromEntries(live); }), 2000);
    return () => { alive = false; clearInterval(tick); if (t) client.removeChannel(t); topic.current = null; };
  }, [server.id, me, locked]);
  const lastTyping = useRef(0);
  const sendTyping = useCallback((on: boolean) => {
    if (prefs.data?.typing_indicators === false) return;
    const now = Date.now();
    if (on && now - lastTyping.current < 2500) return;
    lastTyping.current = on ? now : 0;
    topic.current?.send({ type: 'broadcast', event: 'typing', payload: { u: me, n: myName, on } });
  }, [me, myName, prefs.data?.typing_indicators]);

  const join = async () => {
    tap(); setErr(null);
    try {
      if (custom) { const r = await joinServer(server.id); if (r === 'requested') { setJoinNote('Request sent. You’ll get a notification when you’re in.'); return; } onChanged?.(); }
      else await setServer(me, server.id, true);
      success();
      joined.reload(); members.reload(); overview.reload();
      setTab('overview');
    } catch (e) { setErr((e as Error).message); }
  };
  const leave = async () => {
    if (!(await ask({ title: `Leave ${server.name}?`, body: custom?.my_role === 'owner' ? 'Ownership passes to the next admin or longest member.' : 'You can join again any time.', confirm: 'Leave', destructive: true }))) return;
    await setServer(me, server.id, false); joined.reload(); members.reload();
    if (custom) router.replace('/community?s=discover&v=groups' as never); else setTab('overview');
  };
  const startChat = (text: string) => { setDraft(text); setTab('chat'); };
  const onlineCount = Object.keys(online).length;

  return (
    <View style={{ flex: 1 }}>
      <Header server={server} members={overview.data?.members ?? members.data?.length ?? null} onlineCount={onlineCount} onInfo={room === 'server' ? () => setTab('about') : () => setTab('members')} />
      {locked ? (
        <View style={{ padding: gutter }}><Empty icon="lock" title={`Opens at ${(server.minXp ?? 0).toLocaleString('en-US')} XP`} body={`You have ${xp.toLocaleString('en-US')} XP. Keep going — it opens on its own.`} /></View>
      ) : (
        <>
          <TabBar tabs={tabs} value={shown} onChange={(t) => { tap(); setTab(t); }} />
          {shown === 'overview' && (
            <Overview me={me} myName={myName} server={server} custom={custom} member={member} overview={overview.data} members={members.data ?? []} online={online}
              joinNote={joinNote} onJoin={join} onStart={startChat} onTab={setTab} reloadOverview={overview.reload} />
          )}
          {shown === 'chat' && (
            <ChatView me={me} myName={myName} server={server} member={member} myRank={myRank} channel={channel} setChannel={setChannel} draft={draft} setDraft={setDraft}
              members={members.data ?? []} online={online} typing={typing} sendTyping={sendTyping} canAnnounce={!!overview.data?.can_announce} onJoin={join} joinNote={joinNote}
              privateRoom={isPrivateRoom} custom={custom} />
          )}
          {shown === 'members' && <Members list={members.data ?? []} loading={members.loading} online={online} me={me} newcomers={overview.data?.newcomers ?? []} custom={custom} myRank={myRank} serverId={server.id} />}
          {shown === 'challenges' && <Challenges server={server} />}
          {shown === 'about' && <About me={me} server={server} custom={custom} member={member} myRank={myRank} members={members.data ?? []} onLeave={leave} onJoin={join} />}
          {err && <Txt v="bodyS" color={colors.danger} center style={{ padding: 8 }}>{err}</Txt>}
        </>
      )}
    </View>
  );
}

function Header({ server, members, onlineCount, onInfo }: { server: Sv; members: number | null; onlineCount: number; onInfo: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, height: 60 }}>
      <IconButton icon="chevL" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/community?s=discover&v=groups' as never))} />
      <Pressable accessibilityRole="button" accessibilityLabel={`${server.name} info`} onPress={onInfo} style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={[s.icon, { width: 36, height: 36, borderRadius: 12, backgroundColor: tint(color7(server.color), 0.18) }]}><Icon name={server.icon} size={18} color={server.color} /></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt v="headingS" numberOfLines={1}>{server.name}</Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            {onlineCount > 0 && <View style={s.onlineDot} />}
            <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{[onlineCount > 0 ? `${onlineCount} here now` : null, members != null ? `${members} member${members === 1 ? '' : 's'}` : null].filter(Boolean).join(' · ') || ' '}</Txt>
          </View>
        </View>
      </Pressable>
    </View>
  );
}

const TAB_LABEL: Record<Tab, string> = { overview: 'Welcome', chat: 'Chat', members: 'Members', challenges: 'Challenges', about: 'About' };
function TabBar({ tabs, value, onChange }: { tabs: Tab[]; value: Tab; onChange: (t: Tab) => void }) {
  return (
    <View accessibilityRole="tablist" style={{ borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong, flexShrink: 0 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: gutter, gap: 22 }}>
        {tabs.map((t) => {
          const on = t === value;
          return (
            <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(t)} style={{ paddingVertical: 11, borderBottomWidth: 2, borderColor: on ? colors.textPrimary : 'transparent', marginBottom: -StyleSheet.hairlineWidth }}>
              <Txt v="bodyMStrong" color={on ? colors.textPrimary : colors.textTertiary}>{TAB_LABEL[t]}</Txt>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

// ---- Welcome / overview ----------------------------------------------------------------------------
type Highlight = { id: number; user_id: string; body: string; created_at: string; kind: Kind; data: Record<string, unknown> };
async function fetchHighlights(room: string) {
  if (!supabase || !kindsSupported) return { list: [] as Highlight[], last: null as string | null };
  const [hl, last] = await Promise.all([
    supabase.from('community_messages').select('id, user_id, body, created_at, kind, data').eq('community_id', room).in('kind', ['intro', 'win']).order('created_at', { ascending: false }).limit(8),
    supabase.from('community_messages').select('created_at').eq('community_id', room).order('created_at', { ascending: false }).limit(1),
  ]);
  if (hl.error) { if (/kind/.test(hl.error.message)) kindsSupported = false; return { list: [], last: last.data?.[0]?.created_at ?? null }; }
  return { list: (hl.data ?? []) as Highlight[], last: (last.data?.[0]?.created_at as string | undefined) ?? null };
}

function Overview({ me, myName, server, custom, member, overview, members, online, joinNote, onJoin, onStart, onTab, reloadOverview }: {
  me: string; myName: string; server: Sv; custom?: CustomServer; member: boolean; overview: RoomOverview | null; members: RoomMember[]; online: Record<string, { name: string }>;
  joinNote: string | null; onJoin: () => void; onStart: (text: string) => void; onTab: (t: Tab) => void; reloadOverview: () => void;
}) {
  const hl = useLoad(() => fetchHighlights(server.id), [server.id]);
  const [compose, setCompose] = useState<null | 'intro' | 'announcement'>(null);
  const nameOf = (u: string) => members.find((m) => m.user_id === u)?.name ?? 'Member';
  const intros = (hl.data?.list ?? []).filter((x) => x.kind === 'intro').slice(0, 3);
  const wins = (hl.data?.list ?? []).filter((x) => x.kind === 'win').slice(0, 3);
  const introduced = intros.some((x) => x.user_id === me);
  const [now] = useState(() => Date.now());
  const newMember = member && (!overview?.my_joined_at || now - new Date(overview.my_joined_at).getTime() < 7 * 86_400_000);
  const quiet = !hl.loading && (!hl.data?.last || now - new Date(hl.data.last).getTime() > 86_400_000);
  const here = members.filter((m) => online[m.user_id] && m.user_id !== me).slice(0, 8);
  const newcomers = (overview?.newcomers ?? []).filter((n) => n.user_id !== me).slice(0, 10);

  return (
    <ScrollView contentContainerStyle={{ padding: gutter, paddingBottom: 48, gap: 22 }}>
      {/* Who this group is for */}
      <View style={{ alignItems: 'center', gap: 10, paddingTop: 6 }}>
        <View style={[s.icon, { width: 76, height: 76, borderRadius: 24, backgroundColor: tint(color7(server.color), 0.16), borderWidth: 1, borderColor: tint(color7(server.color), 0.35) }]}><Icon name={server.icon} size={36} color={server.color} /></View>
        <Txt v="displayM" center>{server.name}</Txt>
        <Txt v="bodyL" color={colors.textSecondary} center>{server.blurb}</Txt>
        <Txt v="bodyS" color={colors.textTertiary} center>
          {[overview ? `${overview.members} member${overview.members === 1 ? '' : 's'}` : null, Object.keys(online).length ? `${Object.keys(online).length} here now` : null, overview?.new_this_week ? `${overview.new_this_week} joined this week` : null].filter(Boolean).join(' · ')}
        </Txt>
        {!member && (
          <View style={{ alignSelf: 'stretch', gap: 8, marginTop: 6 }}>
            <Button label={joinNote ? 'Request sent' : custom?.visibility === 'private' ? 'Ask to join' : 'Join group'} disabled={!!joinNote} onPress={onJoin} />
            <Txt v="caption" color={colors.textTertiary} center>{joinNote ?? (custom?.visibility === 'private' ? 'Private group — an admin approves new members.' : 'Free for everyone. You can leave any time.')}</Txt>
          </View>
        )}
      </View>

      {/* A warm first step for newcomers */}
      {newMember && !introduced && (
        <View style={s.welcome}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={[s.icon, { width: 40, height: 40, borderRadius: 20, backgroundColor: tint(colors.steel, 0.16) }]}><Icon name="hand" size={20} color={colors.steel} /></View>
            <View style={{ flex: 1 }}><Txt v="headingS">Welcome, {firstName(myName)}</Txt><Txt v="bodyS" color={colors.textSecondary}>Say hi so people know who you are. One message is enough.</Txt></View>
          </View>
          <Button label="Introduce yourself" icon="hand" onPress={() => { tap(); setCompose('intro'); }} />
        </View>
      )}

      {/* Announcement (pinned, never lost in the chat) */}
      {overview?.announcement && (
        <View style={s.announce}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name="megaphone" size={16} color={colors.gold} /><Txt v="hudS" color={colors.gold}>ANNOUNCEMENT</Txt><View style={{ flex: 1 }} /><Txt v="caption" color={colors.textTertiary}>{ago(overview.announcement.created_at)}</Txt></View>
          <Txt v="bodyM" selectable>{overview.announcement.body}</Txt>
          <Txt v="caption" color={colors.textTertiary}>— {overview.announcement.name}</Txt>
        </View>
      )}
      {overview?.can_announce && <Pressable accessibilityRole="button" onPress={() => setCompose('announcement')} style={s.linkRow}><Icon name="megaphone" size={16} color={colors.textSecondary} /><Txt v="bodyMStrong" color={colors.textSecondary}>Post an announcement</Txt></Pressable>}

      {/* People here now and newcomers */}
      {here.length > 0 && (
        <Section title="Here now">
          <AvatarStrip people={here.map((m) => ({ id: m.user_id, name: m.name, active: new Date().toISOString() }))} />
        </Section>
      )}
      {newcomers.length > 0 && (
        <Section title="New members" action={member ? 'Welcome them' : undefined} onAction={() => onStart(`Welcome ${newcomers.slice(0, 3).map((n) => firstName(n.name)).join(', ')}! Glad you’re here.`)}>
          <AvatarStrip people={newcomers.map((n) => ({ id: n.user_id, name: n.name, sub: ago(n.joined_at) }))} />
        </Section>
      )}

      {/* Highlights: introductions and wins */}
      {(wins.length > 0 || intros.length > 0) && (
        <Section title="Highlights" action="Open chat" onAction={() => onTab('chat')}>
          {[...wins, ...intros].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 4).map((x) => (
            <Pressable key={x.id} accessibilityRole="button" onPress={() => onTab('chat')} style={{ flexDirection: 'row', gap: 12, paddingVertical: 6 }}>
              <PlayerAvatar name={nameOf(x.user_id)} size={38} userId={x.user_id} hideLevel />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt v="bodyMStrong" numberOfLines={1}>{x.user_id === me ? 'You' : nameOf(x.user_id)} <Txt v="bodyS" color={colors.textTertiary}>{x.kind === 'win' ? 'shared a win' : 'introduced themselves'} · {ago(x.created_at)}</Txt></Txt>
                <Txt v="bodyS" color={colors.textSecondary} numberOfLines={2}>{x.kind === 'win' && typeof x.data?.label === 'string' ? `${x.data.label} — ` : ''}{x.body}</Txt>
              </View>
            </Pressable>
          ))}
        </Section>
      )}

      {/* A quiet group gets conversation starters, never fake activity */}
      {member && quiet && (
        <Section title={hl.data?.last ? 'Get the conversation going' : 'Start the first conversation'}>
          <Txt v="bodyS" color={colors.textTertiary}>{hl.data?.last ? 'It’s been quiet for a day. A simple question is the easiest way in.' : 'Nobody has said anything yet. Be the first — tap one to start.'}</Txt>
          <View style={{ gap: 8 }}>
            {STARTERS.map((q) => (
              <Pressable key={q} accessibilityRole="button" onPress={() => { tap(); onStart(q); }} style={({ pressed }) => [s.starter, pressed && { backgroundColor: colors.bgElevated }]}>
                <Icon name="message" size={15} color={colors.steel} /><Txt v="bodyM" style={{ flex: 1 }}>{q}</Txt>
              </Pressable>
            ))}
          </View>
        </Section>
      )}

      <Section title="Group guidelines" action="More" onAction={() => onTab('about')}>
        {GUIDELINES.slice(0, 2).map(([icon, t, b]) => <Guideline key={t} icon={icon} title={t} body={b} />)}
      </Section>

      <ComposeSheet mode={compose} onClose={() => setCompose(null)} me={me} myName={myName} room={server.id} channel={server.groups[0].channels[0].id} replyTo={null}
        onSent={() => { setCompose(null); hl.reload(); reloadOverview(); }} />
    </ScrollView>
  );
}

function Section({ title, action, onAction, children }: { title: string; action?: string; onAction?: () => void; children: React.ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Txt v="headingM">{title}</Txt>
        {action && <Pressable accessibilityRole="button" hitSlop={8} onPress={onAction}><Txt v="bodyMStrong" color={colors.accentLight}>{action}</Txt></Pressable>}
      </View>
      {children}
    </View>
  );
}

function AvatarStrip({ people }: { people: { id: string; name: string; active?: string; sub?: string }[] }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
      {people.map((p) => (
        <Pressable key={p.id} accessibilityRole="link" accessibilityLabel={`${p.name}'s profile`} onPress={() => router.push(`/player/${p.id}` as never)} style={{ width: 62, alignItems: 'center', gap: 5 }}>
          <PlayerAvatar name={p.name} size={52} userId={p.id} active={p.active ?? null} hideLevel />
          <Txt v="caption" numberOfLines={1}>{firstName(p.name)}</Txt>
          {p.sub ? <Txt v="caption" color={colors.textTertiary} style={{ marginTop: -4 }}>{p.sub}</Txt> : null}
        </Pressable>
      ))}
    </ScrollView>
  );
}

function Guideline({ icon, title, body }: { icon: IconName; title: string; body: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12 }}>
      <Icon name={icon} size={17} color={colors.steel} />
      <View style={{ flex: 1 }}><Txt v="bodyMStrong">{title}</Txt><Txt v="bodyS" color={colors.textSecondary}>{body}</Txt></View>
    </View>
  );
}

// ---- Chat --------------------------------------------------------------------------------------------
async function insertMessage(m: { community_id: string; channel: string; user_id: string; body: string; reply_to: number | null; kind?: Kind; data?: Record<string, unknown> }) {
  if (!supabase) throw new Error('offline');
  const row = kindsSupported ? m : { ...m, kind: undefined, data: undefined };
  let { error } = await supabase.from('community_messages').insert(row);
  if (error && /kind|data/.test(error.message) && /column/.test(error.message)) {
    kindsSupported = false;
    ({ error } = await supabase.from('community_messages').insert({ ...m, kind: undefined, data: undefined }));
  }
  if (error) throw new Error(/row-level/.test(error.message) ? 'Join the group to post here.' : error.message);
}

function ChatView({ me, myName, server, member, myRank, channel, setChannel, draft, setDraft, members, online, typing, sendTyping, canAnnounce, onJoin, joinNote, privateRoom, custom }: {
  me: string; myName: string; server: Sv; member: boolean; myRank: number; channel: string; setChannel: (c: string) => void; draft: string; setDraft: (t: string) => void;
  members: RoomMember[]; online: Record<string, { name: string }>; typing: Record<string, { name: string; at: number }>; sendTyping: (on: boolean) => void; canAnnounce: boolean;
  onJoin: () => void; joinNote: string | null; privateRoom: boolean; custom?: CustomServer;
}) {
  const allChannels = server.groups.flatMap((g) => g.channels);
  const [store, setStore] = useState<{ ch: string; msgs: RoomMsg[]; older: 'idle' | 'loading' | 'end' }>({ ch: '', msgs: [], older: 'idle' });
  const current = store.ch === channel;
  const msgs = current ? store.msgs : NONE;
  const older = current ? store.older : 'idle';
  const setMsgs = (f: (l: RoomMsg[]) => RoomMsg[]) => setStore((st) => ({ ...st, msgs: f(st.msgs) }));
  const known = useRef(new Set<string>());
  const [names, setNames] = useState<Record<string, { name: string; username: string | null }>>({});
  const [reactions, setReactions] = useState<{ message_id: number; user_id: string; emoji: string }[]>([]);
  const [reply, setReply] = useState<RoomMsg | null>(null);
  const [editing, setEditing] = useState<RoomMsg | null>(null);
  const [menu, setMenu] = useState<RoomMsg | null>(null);
  const [reporting, setReporting] = useState<RoomMsg | null>(null);
  const [plus, setPlus] = useState(false);
  const [compose, setCompose] = useState<null | 'intro' | 'win' | 'announcement'>(null);
  const [err, setErr] = useState<string | null>(null);
  const ch_ = allChannels.find((c) => c.id === channel) ?? allChannels[0];
  const insets = useSafeAreaInsets();

  async function learnNames(ids: string[]) {
    const missing = [...new Set([...ids, me])].filter((x) => !known.current.has(x));
    if (!missing.length || !supabase) return;
    missing.forEach((x) => known.current.add(x));
    const { data } = await supabase.from('profiles').select('id, name, username').in('id', missing);
    setNames((n) => ({ ...n, ...Object.fromEntries((data ?? []).map((p) => [p.id, { name: p.name || 'Member', username: p.username }])) }));
  }
  const loadReactions = useCallback(async (list: RoomMsg[]) => {
    if (!supabase || !list.length) return;
    const { data } = await supabase.from('community_reactions').select('message_id, user_id, emoji').in('message_id', list.slice(0, 100).map((m) => m.id));
    setReactions((data ?? []) as typeof reactions);
  }, []);
  async function page(c: string, before?: string) {
    if (!supabase) return [];
    const run = (cols: string) => { let q = supabase!.from('community_messages').select(cols).eq('community_id', server.id).eq('channel', c).order('created_at', { ascending: false }).limit(40); if (before) q = q.lt('created_at', before); return q; };
    let { data, error } = kindsSupported ? await run(`${COLS}, kind, data`) : await run(COLS);
    if (error && kindsSupported && /kind|data/.test(error.message)) { kindsSupported = false; ({ data, error } = await run(COLS)); }
    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as RoomMsg[];
  }

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let alive = true;
    page(channel).then((m) => { if (!alive) return; setStore({ ch: channel, msgs: m, older: m.length < 40 ? 'end' : 'idle' }); learnNames(m.map((x) => x.user_id)); loadReactions(m); })
      .catch((e: Error) => { if (alive) { setErr(e.message); setStore({ ch: channel, msgs: [], older: 'end' }); } });
    const rows = userChannel(me, `room:${server.id}:${channel}:${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'community_messages', filter: `community_id=eq.${server.id}` }, (p) => {
        const m = p.new as RoomMsg; if (m.channel !== channel || m.hidden) return;
        setMsgs((l) => (l.some((x) => x.id === m.id) ? l : [m, ...l])); learnNames([m.user_id]);
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'community_messages', filter: `community_id=eq.${server.id}` }, (p) => {
        const m = p.new as RoomMsg; setMsgs((l) => (m.hidden ? l.filter((x) => x.id !== m.id) : l.map((x) => (x.id === m.id ? { ...x, ...m } : x))));
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'community_messages' }, (p) => { const id = (p.old as { id: number }).id; setMsgs((l) => l.filter((x) => x.id !== id)); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'community_reactions' }, () => setMsgs((l) => { loadReactions(l); return l; }))
      .subscribe();
    return () => { alive = false; client.removeChannel(rows); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [server.id, channel]);

  const loadOlder = async () => {
    if (older !== 'idle' || !msgs.length) return;
    setStore((st) => ({ ...st, older: 'loading' }));
    try { const more = await page(channel, msgs[msgs.length - 1].created_at); setStore((st) => ({ ...st, msgs: [...st.msgs, ...more.filter((m) => !st.msgs.some((x) => x.id === m.id))], older: more.length < 40 ? 'end' : 'idle' })); learnNames(more.map((x) => x.user_id)); }
    catch { setStore((st) => ({ ...st, older: 'idle' })); }
  };

  const send = async () => {
    const b = draft.trim();
    if (!b || !supabase) return;
    setErr(null);
    sendTyping(false);
    if (editing) {
      const { error } = await supabase.from('community_messages').update({ body: b }).eq('id', editing.id);
      if (error) { setErr(error.message); return; }
      setMsgs((l) => l.map((x) => (x.id === editing.id ? { ...x, body: b, edited_at: new Date().toISOString() } : x)));
      setEditing(null); setDraft(''); return;
    }
    try { await insertMessage({ community_id: server.id, channel, body: b, user_id: me, reply_to: reply?.id ?? null }); setDraft(''); setReply(null); }
    catch (e) { setErr((e as Error).message); }
  };
  const toggleReaction = async (m: RoomMsg, e: string) => {
    if (!supabase) return;
    tap();
    const mine = reactions.some((r) => r.message_id === m.id && r.user_id === me && r.emoji === e);
    setReactions((rs) => (mine ? rs.filter((r) => !(r.message_id === m.id && r.user_id === me && r.emoji === e)) : [...rs, { message_id: m.id, user_id: me, emoji: e }]));
    if (mine) await supabase.from('community_reactions').delete().eq('message_id', m.id).eq('user_id', me).eq('emoji', e);
    else await supabase.from('community_reactions').insert({ message_id: m.id, user_id: me, emoji: e });
    loadReactions(msgs);
  };
  /** One-tap encouragement: a "cheer" reply under someone's intro or win. */
  const cheer = async (m: RoomMsg, text: string) => {
    tap(); setErr(null);
    try { await insertMessage({ community_id: server.id, channel, body: text, user_id: me, reply_to: m.id, kind: 'cheer' }); success(); }
    catch (e) { setErr((e as Error).message); }
  };
  const remove = async (m: RoomMsg) => {
    if (!(await ask({ title: 'Delete this message?', body: 'It’s removed for everyone.', confirm: 'Delete', destructive: true }))) return;
    await supabase?.from('community_messages').delete().eq('id', m.id); setMsgs((l) => l.filter((x) => x.id !== m.id));
  };

  const byId = useMemo(() => new Map(msgs.map((m) => [m.id, m])), [msgs]);
  const countsBy = useMemo(() => {
    const by = new Map<number, Record<string, number>>();
    for (const r of reactions) { const c = by.get(r.message_id) ?? {}; c[r.emoji] = (c[r.emoji] ?? 0) + 1; by.set(r.message_id, c); }
    return by;
  }, [reactions]);
  const cheeredBy = useMemo(() => new Set(msgs.filter((m) => m.user_id === me && m.kind === 'cheer' && m.reply_to).map((m) => m.reply_to!)), [msgs, me]);
  const nameOf = (u: string) => (u === me ? 'You' : names[u]?.name ?? members.find((m) => m.user_id === u)?.name ?? 'Member');
  const myUsername = names[me]?.username;
  const typers = Object.entries(typing).map(([, v]) => firstName(v.name));

  // "@an" → suggest members whose username starts with "an".
  const mention = /(^|\s)@([a-z0-9_]{0,20})$/i.exec(draft);
  const suggestions = mention ? members.filter((m) => m.username && m.user_id !== me && m.username.toLowerCase().startsWith(mention[2].toLowerCase())).slice(0, 5) : [];

  // Rows with day separators (list is inverted: newest first).
  type Item = { kind: 'msg'; m: RoomMsg; first: boolean; last: boolean } | { kind: 'day'; key: string; label: string };
  const items: Item[] = useMemo(() => {
    const out: Item[] = [];
    msgs.forEach((m, i) => {
      const prev = msgs[i + 1]; // older
      const next = msgs[i - 1]; // newer
      const near = (a?: RoomMsg, b?: RoomMsg) => !!a && !!b && a.user_id === b.user_id && (a.kind ?? 'text') === 'text' && (b.kind ?? 'text') === 'text' && Math.abs(new Date(a.created_at).getTime() - new Date(b.created_at).getTime()) < 5 * 60_000;
      out.push({ kind: 'msg', m, first: !near(m, prev), last: !near(m, next) });
      if (!prev || dayLabel(prev.created_at) !== dayLabel(m.created_at)) out.push({ kind: 'day', key: `d-${m.id}`, label: dayLabel(m.created_at) });
    });
    return out;
  }, [msgs]);

  return (
    <View style={{ flex: 1 }}>
      {allChannels.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ paddingHorizontal: gutter, paddingVertical: 8, gap: 8 }}>
          {allChannels.map((c) => {
            const on = c.id === channel;
            return (
              <Pressable key={c.id} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={`Topic: ${pretty(c.name)}`} onPress={() => { tap(); setChannel(c.id); setReply(null); setEditing(null); }}
                style={[s.topic, on && { backgroundColor: colors.accent, borderColor: colors.accent }]}>
                <Txt v="bodyS" color={on ? colors.textOnAccent : colors.textSecondary} style={on ? { fontWeight: '700' } : undefined}>{pretty(c.name)}</Txt>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
      {!current ? <ActivityIndicator color={colors.textTertiary} style={{ flex: 1 }} /> : (
        <FlatList
          inverted
          data={items}
          keyExtractor={(r) => (r.kind === 'msg' ? String(r.m.id) : r.key)}
          contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 12, gap: 2, flexGrow: msgs.length ? undefined : 1 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          onEndReached={loadOlder}
          onEndReachedThreshold={0.3}
          ListEmptyComponent={
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: 10, paddingHorizontal: 12, transform: [{ scaleY: -1 }] }}>
              <View style={[s.icon, { width: 56, height: 56, borderRadius: 28, backgroundColor: tint(colors.steel, 0.12) }]}><Icon name="message" size={24} color={colors.steel} /></View>
              <Txt v="headingM" center>Start the conversation</Txt>
              <Txt v="bodyS" color={colors.textSecondary} center>{ch_.topic}. Nobody has written here yet — a friendly question is the easiest way in.</Txt>
              {member && STARTERS.slice(0, 3).map((q) => (
                <Pressable key={q} accessibilityRole="button" onPress={() => { tap(); setDraft(q); }} style={({ pressed }) => [s.starter, { alignSelf: 'stretch' }, pressed && { backgroundColor: colors.bgElevated }]}>
                  <Icon name="message" size={15} color={colors.steel} /><Txt v="bodyM" style={{ flex: 1 }}>{q}</Txt>
                </Pressable>
              ))}
            </View>
          }
          ListFooterComponent={older === 'loading' ? <ActivityIndicator color={colors.textTertiary} /> : older === 'end' && msgs.length > 0 ? (
            <View style={{ alignItems: 'center', gap: 4, paddingVertical: 16 }}>
              <Txt v="headingS">This is the start of {pretty(ch_.name)}</Txt>
              <Txt v="bodyS" color={colors.textTertiary} center>{ch_.topic}. Visible to members and moderators — not end-to-end encrypted.</Txt>
            </View>
          ) : undefined}
          renderItem={({ item }) => item.kind === 'day'
            ? <Txt v="caption" color={colors.textTertiary} center style={{ paddingVertical: 10 }}>{item.label}</Txt>
            : <Message m={item.m} me={me} first={item.first} last={item.last} nameOf={nameOf} parent={item.m.reply_to ? byId.get(item.m.reply_to) ?? null : null}
                counts={countsBy.get(item.m.id)} reactions={reactions} online={!!online[item.m.user_id]} mentionsMe={!!myUsername && item.m.body.toLowerCase().includes(`@${myUsername}`)}
                cheered={cheeredBy.has(item.m.id)} canCheer={member && item.m.user_id !== me}
                onCheer={(t) => cheer(item.m, t)} onLong={() => { tap(); setMenu(item.m); }} onReact={(e) => toggleReaction(item.m, e)} />}
        />
      )}
      {typers.length > 0 && <Txt v="caption" color={colors.textTertiary} style={{ paddingHorizontal: gutter, paddingBottom: 4 }}>{typers.slice(0, 3).join(', ')} {typers.length > 1 ? 'are' : 'is'} typing…</Txt>}
      {err && <Txt v="bodyS" color={colors.danger} center style={{ paddingHorizontal: gutter, paddingBottom: 4 }}>{err}</Txt>}
      {suggestions.length > 0 && (
        <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 6, gap: 8 }}>
          {suggestions.map((m) => (
            <Pressable key={m.user_id} accessibilityRole="button" accessibilityLabel={`Mention ${m.name}`} onPress={() => setDraft(draft.replace(/@([a-z0-9_]{0,20})$/i, `@${m.username} `))} style={s.mentionChip}>
              <PlayerAvatar name={m.name} size={22} userId={m.user_id} hideLevel /><Txt v="bodyS">@{m.username}</Txt>
            </Pressable>
          ))}
        </ScrollView>
      )}
      {member ? (
        <View>
          <Composer value={draft} onChange={setDraft} onSend={send} placeholder={editing ? 'Edit message' : `Message ${pretty(ch_.name)}`} maxLength={1000}
            onAttach={editing ? undefined : () => setPlus(true)} attachIcon="plus" attachLabel="Share a win, introduce yourself" onTyping={() => sendTyping(true)}
            context={editing ? 'Editing message' : reply ? `Replying to ${nameOf(reply.user_id)}: ${reply.body}` : null} onCancelContext={() => { setReply(null); setEditing(null); setDraft(''); }} />
        </View>
      ) : (
        <View style={[s.joinBar, { paddingBottom: insets.bottom + 12 }]}>
          <Txt v="bodyS" color={colors.textSecondary} style={{ flex: 1 }}>{joinNote ?? 'Join to say hi and take part.'}</Txt>
          <Button label={custom?.visibility === 'private' ? 'Ask to join' : 'Join'} disabled={!!joinNote} onPress={onJoin} style={{ minHeight: 42, paddingHorizontal: 18 }} />
        </View>
      )}

      <ActionSheet visible={plus} onClose={() => setPlus(false)} title="Share with the group" actions={[
        { icon: 'trophy', label: 'Share a win', onPress: () => setCompose('win') },
        ...(!privateRoom ? [{ icon: 'hand' as const, label: 'Introduce yourself', onPress: () => setCompose('intro') }] : []),
        ...(canAnnounce ? [{ icon: 'megaphone' as const, label: 'Post an announcement', onPress: () => setCompose('announcement') }] : []),
      ]} />
      <ComposeSheet mode={compose} onClose={() => setCompose(null)} me={me} myName={myName} room={server.id} channel={channel} replyTo={null} onSent={() => setCompose(null)} />
      <ActionSheet visible={!!menu} onClose={() => setMenu(null)} title={menu?.body}
        header={menu ? <View style={{ flexDirection: 'row', justifyContent: 'space-around', paddingBottom: 8 }}>{REACTIONS.map(({ id: k, icon, label }) => <Pressable key={k} accessibilityLabel={`React: ${label}`} onPress={() => { const m = menu; setMenu(null); toggleReaction(m, k); }} style={s.reactBtn}><Icon name={icon} size={20} color={colors.textSecondary} /></Pressable>)}</View> : null}
        actions={menu ? [
          ...(member ? [{ icon: 'message' as const, label: 'Reply', onPress: () => { setEditing(null); setReply(menu); } }] : []),
          ...(menu.user_id === me ? [
            ...((menu.kind ?? 'text') === 'text' || menu.kind === 'cheer' ? [{ icon: 'edit' as const, label: 'Edit', onPress: () => { setReply(null); setEditing(menu); setDraft(menu.body); } }] : []),
            { icon: 'trash' as const, label: 'Delete', danger: true, onPress: () => remove(menu) },
          ] : [
            { icon: 'user' as const, label: `View ${nameOf(menu.user_id)}’s profile`, onPress: () => router.push(`/player/${menu.user_id}` as never) },
            ...(myRank >= 2 ? [{ icon: 'trash' as const, label: 'Delete (moderator)', danger: true, onPress: () => remove(menu) }] : []),
            { icon: 'flag' as const, label: 'Report message', danger: true, onPress: () => setReporting(menu) },
          ]),
        ] : []} />
      <ReportSheet visible={!!reporting} onClose={() => setReporting(null)} onSubmit={(reason) => report('room_message', reporting!.id, null, reason) as Promise<void>} />
    </View>
  );
}

const pretty = (name: string) => { const t = name.replace(/-/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); };

function Message({ m, me, first, last, nameOf, parent, counts, reactions, online, mentionsMe, cheered, canCheer, onCheer, onLong, onReact }: {
  m: RoomMsg; me: string; first: boolean; last: boolean; nameOf: (u: string) => string; parent: RoomMsg | null; counts?: Record<string, number>; reactions: { message_id: number; user_id: string; emoji: string }[];
  online: boolean; mentionsMe: boolean; cheered: boolean; canCheer: boolean; onCheer: (t: string) => void; onLong: () => void; onReact: (e: string) => void;
}) {
  const mine = m.user_id === me;
  const name = nameOf(m.user_id);
  const kind = m.kind ?? 'text';
  const rs = Object.entries(counts ?? {});
  const reactRow = rs.length > 0 && (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, alignSelf: mine && kind === 'text' ? 'flex-end' : 'flex-start', marginLeft: mine || kind !== 'text' ? 0 : 40 }}>
      {rs.map(([e, n]) => {
        const on = reactions.some((r) => r.message_id === m.id && r.user_id === me && r.emoji === e);
        return (
          <Pressable key={e} accessibilityLabel={`${n} ${e}`} onPress={() => onReact(e)} style={[s.reaction, on && { borderColor: colors.steel, backgroundColor: colors.accentSoft }]}>
            <Icon name={reactionIcon(e)} size={12} color={on ? colors.steel : colors.textSecondary} /><Txt v="caption" color={colors.textSecondary}>{n}</Txt>
          </Pressable>
        );
      })}
    </View>
  );

  // Moments: introductions, wins and announcements are cards everyone can respond to in one tap.
  if (kind === 'intro' || kind === 'win' || kind === 'announcement') {
    const label = typeof m.data?.label === 'string' ? m.data.label : null;
    const ann = kind === 'announcement';
    return (
      <View style={{ paddingVertical: 6, gap: 4 }}>
        <View style={[s.moment, ann && { borderColor: tint(colors.gold, 0.4), backgroundColor: tint(colors.gold, 0.05) }]}>
          <Pressable onLongPress={onLong} delayLongPress={280} accessibilityHint="Long press for options" style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <PlayerAvatar name={name} size={36} userId={m.user_id} hideLevel />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt v="hudS" color={ann ? colors.gold : colors.accentLight}>{kind === 'intro' ? 'NEW HERE' : kind === 'win' ? 'WIN' : 'ANNOUNCEMENT'}</Txt>
                <Txt v="bodyMStrong" numberOfLines={1}>{kind === 'intro' ? `${mine ? 'You' : name} introduced ${mine ? 'yourself' : 'themselves'}` : kind === 'win' ? (label ?? `${name} shared a win`) : name}</Txt>
              </View>
              <Icon name={kind === 'intro' ? 'hand' : kind === 'win' ? 'trophy' : 'megaphone'} size={20} color={ann ? colors.gold : colors.steel} />
            </View>
            <Txt v="bodyM" selectable>{m.body}</Txt>
          </Pressable>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Txt v="caption" color={colors.textTertiary} style={{ flex: 1 }}>{kind === 'win' && !mine ? `${name} · ` : ''}{timeOf(m.created_at)}{m.edited_at ? ' · edited' : ''}</Txt>
            {canCheer && !ann && (cheered ? <Txt v="bodyS" color={colors.success}>{kind === 'intro' ? 'Welcomed' : 'Congratulated'}</Txt> : (
              <Pressable accessibilityRole="button" onPress={() => onCheer(kind === 'intro' ? `Welcome, ${firstName(name)}! Glad you’re here.` : `Congrats, ${firstName(name)}! Well earned.`)} style={s.cheerBtn}>
                <Icon name={kind === 'intro' ? 'hand' : 'star'} size={14} color={colors.textOnAccent} /><Txt v="bodyS" color={colors.textOnAccent} style={{ fontWeight: '700' }}>{kind === 'intro' ? 'Welcome' : 'Congratulate'}</Txt>
              </Pressable>
            ))}
          </View>
        </View>
        {reactRow}
      </View>
    );
  }

  return (
    <View style={{ paddingTop: first ? 8 : 0, gap: 3 }}>
      {!mine && first && <Txt v="caption" color={colors.textTertiary} style={{ marginLeft: 52 }}>{name}</Txt>}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, justifyContent: mine ? 'flex-end' : 'flex-start' }}>
        {!mine && <View style={{ width: 32 }}>{last && <PlayerAvatar name={name} size={32} userId={m.user_id} active={online ? new Date().toISOString() : null} hideLevel link />}</View>}
        <Pressable onLongPress={onLong} delayLongPress={280} accessibilityHint="Long press to react, reply or report"
          style={[s.bubble, mine ? s.mine : s.theirs, mentionsMe && { borderColor: colors.steel },
            mine ? { borderBottomRightRadius: last ? 6 : 18, borderTopRightRadius: first ? 18 : 6 } : { borderBottomLeftRadius: last ? 6 : 18, borderTopLeftRadius: first ? 18 : 6 }]}>
          {parent && (
            <View style={{ borderLeftWidth: 3, borderLeftColor: colors.steel, paddingLeft: 8 }}>
              <Txt v="caption" color={colors.accentLight}>{nameOf(parent.user_id)}</Txt>
              <Txt v="bodyS" color={colors.textSecondary} numberOfLines={2}>{parent.body}</Txt>
            </View>
          )}
          {kind === 'cheer' && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Icon name="sparkles" size={12} color={colors.steel} /><Txt v="caption" color={colors.steel}>Cheer</Txt></View>}
          <Txt v="bodyL" selectable>{m.body}</Txt>
          <Txt v="caption" color={mine ? 'rgba(214, 226, 248, 0.6)' : colors.textTertiary} style={{ alignSelf: 'flex-end' }}>{m.edited_at ? 'edited · ' : ''}{timeOf(m.created_at)}</Txt>
        </Pressable>
      </View>
      {reactRow}
    </View>
  );
}

/** Write an introduction, a win or an announcement (each shows as a card in the chat). */
function ComposeSheet({ mode, onClose, me, myName, room, channel, replyTo, onSent }: { mode: null | 'intro' | 'win' | 'announcement'; onClose: () => void; me: string; myName: string; room: string; channel: string; replyTo: number | null; onSent: () => void }) {
  const [label, setLabel] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [was, setWas] = useState(mode);
  if (was !== mode) {
    setWas(mode);
    if (mode) { setErr(null); setLabel(''); setBody(mode === 'intro' ? `Hi, I’m ${firstName(myName)}! I’m working on ` : ''); }
  }
  const ok = mode === 'win' ? !!label.trim() : body.trim().length > (mode === 'intro' ? 20 : 0);
  const submit = async () => {
    if (!mode) return;
    setBusy(true); setErr(null);
    try {
      await insertMessage({ community_id: room, channel, user_id: me, reply_to: replyTo, kind: mode, body: mode === 'win' ? (body.trim() || label.trim()) : body.trim(), data: mode === 'win' ? { label: label.trim().slice(0, 80) } : {} });
      success(); onSent();
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const input = (v: string, set: (t: string) => void, ph: string, multi: boolean, max: number) => (
    <TextInput value={v} onChangeText={set} placeholder={ph} placeholderTextColor={colors.textTertiary} multiline={multi} maxLength={max} maxFontSizeMultiplier={1.3}
      style={[type.bodyL, { minHeight: multi ? 100 : 48, maxHeight: 200, color: colors.textPrimary, backgroundColor: colors.bgElevated, borderRadius: radius.lg, paddingHorizontal: 14, paddingVertical: 12, textAlignVertical: multi ? 'top' : 'center' }]} />
  );
  return (
    <Sheet visible={!!mode} onClose={onClose} locked={busy} icon={mode === 'intro' ? 'hand' : mode === 'win' ? 'trophy' : 'megaphone'} tone={mode === 'announcement' ? 'gold' : 'steel'}
      title={mode === 'intro' ? 'Introduce yourself' : mode === 'win' ? 'Share a win' : 'Announcement'}
      subtitle={mode === 'intro' ? 'A few lines: who you are, what you’re working on, why you joined.' : mode === 'win' ? 'Big or small — the group gets to celebrate it with you.' : 'Shown at the top of the group’s welcome page.'}
      footer={<Button label={busy ? 'Posting…' : mode === 'intro' ? 'Say hi' : mode === 'win' ? 'Share win' : 'Post announcement'} disabled={!ok || busy} onPress={submit} />}>
      <View style={{ gap: 10 }}>
        {mode === 'win' && input(label, setLabel, 'e.g. 30 days without skipping a workout', false, 80)}
        {input(body, setBody, mode === 'win' ? 'Add a few words (optional)' : mode === 'intro' ? 'Hi, I’m…' : 'What should everyone know?', true, 1000)}
        {mode === 'intro' && <Txt v="caption" color={colors.textTertiary}>Share only what you’re comfortable with. Nothing from your habits or progress is added automatically.</Txt>}
        {err && <Txt v="bodyS" color={colors.danger}>{err}</Txt>}
      </View>
    </Sheet>
  );
}

// ---- Members, challenges, about ------------------------------------------------------------------------
function Members({ list, loading, online, me, newcomers, custom, myRank, serverId }: { list: RoomMember[]; loading: boolean; online: Record<string, { name: string }>; me: string; newcomers: { user_id: string }[]; custom?: CustomServer; myRank: number; serverId: string }) {
  const [q, setQ] = useState('');
  const isNew = new Set(newcomers.map((n) => n.user_id));
  const term = q.trim().toLowerCase();
  const shown = list.filter((m) => !term || m.name.toLowerCase().includes(term) || (m.username ?? '').toLowerCase().includes(term));
  const on = shown.filter((m) => online[m.user_id] || isOnline(m.last_active));
  const off = shown.filter((m) => !on.includes(m));
  const row = (m: RoomMember, live: boolean) => (
    <Pressable key={m.user_id} accessibilityRole="link" onPress={() => router.push(`/player/${m.user_id}` as never)} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }, pressed && { opacity: 0.7 }]}>
      <PlayerAvatar name={m.name} crest={m.crest} size={44} active={live ? new Date().toISOString() : null} hideLevel userId={m.user_id} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt v="bodyMStrong" numberOfLines={1}>{m.user_id === me ? 'You' : m.name}</Txt>
        <Txt v="bodyS" color={colors.textTertiary} numberOfLines={1}>{[m.username ? `@${m.username}` : null, live ? 'Here now' : m.last_active ? `Active ${ago(m.last_active)} ago` : null].filter(Boolean).join(' · ')}</Txt>
      </View>
      {isNew.has(m.user_id) && <View style={s.tag}><Txt v="caption" color={colors.steel}>New</Txt></View>}
      {m.role !== 'member' && <View style={s.tag}><Txt v="caption" color={colors.textSecondary}>{m.role[0].toUpperCase() + m.role.slice(1)}</Txt></View>}
    </Pressable>
  );
  return (
    <ScrollView contentContainerStyle={{ padding: gutter, paddingBottom: 48, gap: 6 }} keyboardShouldPersistTaps="handled">
      <View style={s.search}>
        <Icon name="search" size={16} color={colors.textTertiary} />
        <TextInput value={q} onChangeText={setQ} placeholder="Search members" placeholderTextColor={colors.textTertiary} accessibilityLabel="Search members" maxFontSizeMultiplier={1.3} style={[type.bodyM, { flex: 1, color: colors.textPrimary, height: '100%' }]} />
      </View>
      {custom && myRank >= 3 && custom.pending > 0 && (
        <Pressable accessibilityRole="button" onPress={() => router.push(`/server-settings/${serverId}` as never)} style={[s.linkRow, { marginTop: 8 }]}>
          <Icon name="users" size={16} color={colors.steel} /><Txt v="bodyMStrong" style={{ flex: 1 }}>{custom.pending} request{custom.pending === 1 ? '' : 's'} to join</Txt><Icon name="chevR" size={16} color={colors.textTertiary} />
        </Pressable>
      )}
      {loading ? <ActivityIndicator color={colors.textTertiary} style={{ padding: 20 }} /> : (
        <>
          {on.length > 0 && <Txt v="caption" color={colors.textTertiary} style={{ marginTop: 12 }}>HERE NOW — {on.length}</Txt>}
          {on.map((m) => row(m, true))}
          <Txt v="caption" color={colors.textTertiary} style={{ marginTop: 12 }}>MEMBERS — {off.length}</Txt>
          {off.map((m) => row(m, false))}
          {list.length === 0 && <Txt v="bodyS" color={colors.textTertiary}>No members yet. Be the first to join.</Txt>}
          <Txt v="caption" color={colors.textTertiary} center style={{ marginTop: 12 }}>Private profiles aren’t listed. Online status only shows for people who share it.</Txt>
        </>
      )}
    </ScrollView>
  );
}

function Challenges({ server }: { server: Sv }) {
  const cat = CHALLENGE_CATEGORY[server.id] ?? '';
  const list = useLoad(() => ch.directory('', cat, 'popular').catch(() => []), [cat]);
  const active = (list.data ?? []).filter((c) => c.status === 'active').slice(0, 12);
  return (
    <ScrollView contentContainerStyle={{ padding: gutter, paddingBottom: 48, gap: 12 }}>
      <Txt v="bodyM" color={colors.textSecondary}>{cat ? `${ch.categoryLabel(cat)} challenges people are doing now. Join one together and cheer each other on in the chat.` : 'Challenges people are doing now. Join one together and cheer each other on in the chat.'}</Txt>
      {list.loading ? <ActivityIndicator color={colors.textTertiary} /> : active.length === 0 ? (
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: 24 }}>
          <Icon name="flag" size={26} color={colors.textTertiary} />
          <Txt v="headingS">No challenges here yet</Txt>
          <Txt v="bodyS" color={colors.textTertiary} center>Start one for the group — pick a template and share it in the chat.</Txt>
        </View>
      ) : active.map((c) => (
        <Pressable key={c.id} accessibilityRole="link" onPress={() => router.push(`/event/${c.id}` as never)} style={({ pressed }) => [s.challenge, pressed && { backgroundColor: colors.bgElevated }]}>
          <View style={[s.icon, { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.accentSoft }]}><Icon name="flag" size={18} color={colors.steel} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt v="bodyMStrong" numberOfLines={1}>{c.title}</Txt>
            <Txt v="bodyS" color={colors.textTertiary} numberOfLines={1}>{[`${c.days} days`, `${c.participants} joined`, c.active_today ? `${c.active_today} active today` : null, c.friends_in ? `${c.friends_in} friends` : null].filter(Boolean).join(' · ')}</Txt>
          </View>
          {c.joined ? <Txt v="caption" color={colors.accentLight}>JOINED</Txt> : <Icon name="chevR" size={16} color={colors.textTertiary} />}
        </Pressable>
      ))}
      <Button label="Start a challenge" icon="plus" kind="secondary" onPress={() => router.push('/event/new' as never)} />
    </ScrollView>
  );
}

function About({ me, server, custom, member, myRank, members, onLeave, onJoin }: { me: string; server: Sv; custom?: CustomServer; member: boolean; myRank: number; members: RoomMember[]; onLeave: () => void; onJoin: () => void }) {
  const [reporting, setReporting] = useState(false);
  const policy = useLoad(async () => {
    if (!supabase) return null;
    const { data, error } = await supabase.from('profiles').select('mention_policy').eq('id', me).maybeSingle();
    return error ? null : ((data?.mention_policy as 'everyone' | 'friends' | 'nobody' | undefined) ?? 'everyone');
  }, [me]);
  const [saving, setSaving] = useState<string | null>(null);
  const setPolicy = async (p: 'everyone' | 'friends' | 'nobody') => {
    if (!supabase) return;
    tap(); setSaving(p);
    const { error } = await supabase.from('profiles').update({ mention_policy: p }).eq('id', me);
    setSaving(null);
    if (!error) policy.reload();
  };
  const owner = members.find((m) => m.role === 'owner');
  const admins = members.filter((m) => m.role === 'admin' || m.role === 'moderator');
  return (
    <ScrollView contentContainerStyle={{ padding: gutter, paddingBottom: 48, gap: 24 }}>
      <View style={{ gap: 8 }}>
        <Txt v="headingM">About</Txt>
        <Txt v="bodyM" color={colors.textSecondary}>{server.blurb}</Txt>
        <Txt v="bodyS" color={colors.textTertiary}>{custom ? `${custom.visibility === 'private' ? 'Private' : 'Public'} group made by a member` : 'Official ASCEND group'}{owner ? ` · Owner: ${owner.name}` : ''}{admins.length ? ` · Admins: ${admins.slice(0, 3).map((a) => a.name).join(', ')}` : ''}</Txt>
      </View>

      <View style={{ gap: 12 }}>
        <Txt v="headingM">Guidelines</Txt>
        {GUIDELINES.map(([icon, t, b]) => <Guideline key={t} icon={icon} title={t} body={b} />)}
        <Pressable accessibilityRole="link" onPress={() => router.push('/safety' as never)}><Txt v="bodyMStrong" color={colors.accentLight}>Full community rules and how reports work</Txt></Pressable>
      </View>

      {policy.data && (
        <View style={{ gap: 10 }}>
          <Txt v="headingM">Who can @mention you</Txt>
          <Txt v="bodyS" color={colors.textTertiary}>Applies in every group. People you block can never reach you.</Txt>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['everyone', 'friends', 'nobody'] as const).map((p) => {
              const on = policy.data === p;
              return (
                <Pressable key={p} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setPolicy(p)}
                  style={[s.topic, { flex: 1, justifyContent: 'center' }, on && { backgroundColor: colors.accentSoft, borderColor: colors.steel }]}>
                  {saving === p ? <ActivityIndicator size="small" color={colors.textTertiary} /> : <Txt v="bodyS" color={on ? colors.textPrimary : colors.textSecondary}>{p === 'everyone' ? 'Everyone' : p === 'friends' ? 'Friends' : 'Nobody'}</Txt>}
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      <View style={s.list}>
        <ListLink icon="bell" label="Notification settings" onPress={() => router.push('/notification-settings' as never)} />
        <ListLink icon="lock" label="Privacy & who can message you" onPress={() => router.push('/public-profile' as never)} />
        {custom && myRank >= 3 && <ListLink icon="settings" label={`Group settings${custom.pending ? ` · ${custom.pending} request${custom.pending > 1 ? 's' : ''}` : ''}`} onPress={() => router.push(`/server-settings/${server.id}` as never)} />}
        {custom && custom.my_role !== 'owner' && <ListLink icon="flag" label="Report group" danger onPress={() => setReporting(true)} />}
        {member ? <ListLink icon="logout" label="Leave group" danger onPress={onLeave} last /> : <ListLink icon="plus" label="Join group" onPress={onJoin} last />}
      </View>
      <Txt v="caption" color={colors.textTertiary} center>Group chats aren’t end-to-end encrypted: members and moderators can read them. Never share private details here.</Txt>
      <ReportSheet visible={reporting} onClose={() => setReporting(false)} onSubmit={(reason) => reportServer(server.id, reason) as Promise<void>} />
    </ScrollView>
  );
}

function ListLink({ icon, label, onPress, danger, last }: { icon: IconName; label: string; onPress: () => void; danger?: boolean; last?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={() => { tap(); onPress(); }} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 14 }, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.borderSubtle }, pressed && { backgroundColor: colors.bgElevated }]}>
      <Icon name={icon} size={18} color={danger ? colors.danger : colors.textSecondary} />
      <Txt v="bodyMStrong" color={danger ? colors.danger : colors.textPrimary} style={{ flex: 1 }}>{label}</Txt>
      {!danger && <Icon name="chevR" size={16} color={colors.textTertiary} />}
    </Pressable>
  );
}

const s = StyleSheet.create({
  icon: { alignItems: 'center', justifyContent: 'center' },
  onlineDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#3DDC97' },
  welcome: { gap: 14, padding: 16, borderRadius: radius.xl, backgroundColor: tint(colors.steel, 0.06), borderWidth: 1, borderColor: tint(colors.steel, 0.25) },
  announce: { gap: 8, padding: 16, borderRadius: radius.xl, backgroundColor: tint(colors.gold, 0.05), borderWidth: 1, borderColor: tint(colors.gold, 0.3) },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderSubtle },
  starter: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderStrong },
  topic: { flexDirection: 'row', alignItems: 'center', height: 32, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderStrong },
  bubble: { maxWidth: '78%', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18, borderWidth: 1, gap: 4 },
  mine: { backgroundColor: MINE, borderColor: tint(colors.steel, 0.28) },
  theirs: { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
  moment: { gap: 10, padding: 14, borderRadius: radius.xl, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: tint(colors.steel, 0.3) },
  cheerBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.accent },
  reaction: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, height: 24, borderRadius: 12, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.bgElevated },
  reactBtn: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgElevated },
  mentionChip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingLeft: 5, paddingRight: 12, borderRadius: radius.pill, backgroundColor: colors.bgElevated },
  joinBar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: gutter, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 42, paddingHorizontal: 14, borderRadius: radius.lg, backgroundColor: colors.bgElevated },
  tag: { paddingHorizontal: 8, height: 22, borderRadius: 11, justifyContent: 'center', backgroundColor: colors.bgElevated },
  challenge: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderSubtle },
  list: { borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderSubtle, overflow: 'hidden' },
});
