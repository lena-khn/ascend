import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, FlatList, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionSheet, Composer, dayLabel, E2EEBadge, reactionIcon, REACTIONS, ReportSheet, timeOf } from '@/components/chat-ui';
import { Icon } from '@/components/icon';
import { PlayerAvatar, SignedIn } from '@/components/social';
import { Button, Card, IconButton, Row, tap, TopBar, Txt } from '@/components/ui';
import * as chat from '@/lib/chat';
import type { Payload } from '@/lib/e2ee-core';
import { ago, blockPlayer, isOnline, myProfileCached, useLoad } from '@/lib/social';
import { useSession } from '@/lib/sync';
import { levelFromXp } from '@/lib/xp';
import { rankOf, totalXp, useApp } from '@/store/app';
import { colors, gutter, radius, tint, type } from '@/theme';

/** Your own message bubbles: deep steel, so white text reads and the accent stays restrained. */
const MINE = '#17233A';

/** A direct or group chat, end-to-end encrypted. */
export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const session = useSession();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bgBase, paddingTop: insets.top }}>
      {!session && <View style={{ paddingHorizontal: gutter }}><TopBar title="Chat" /></View>}
      <View style={{ flex: 1, paddingHorizontal: session ? 0 : gutter }}><SignedIn>{(me) => <Thread id={id!} me={me} />}</SignedIn></View>
    </View>
  );
}

type Row_ = { kind: 'msg'; m: chat.Msg } | { kind: 'day'; label: string; key: string };

function Thread({ id, me }: { id: string; me: string }) {
  const s = useApp();
  const meta = useLoad(() => chat.info(id), [id]);
  const ppl = useLoad(() => chat.people(id), [id]);
  const [msgs, setMsgs] = useState<chat.Msg[]>([]);
  const [loading, setLoading] = useState(true);
  const [older, setOlder] = useState<'idle' | 'loading' | 'end'>('idle');
  const [draft, setDraft] = useState('');
  const [reply, setReply] = useState<chat.Msg | null>(null);
  const [editing, setEditing] = useState<chat.Msg | null>(null);
  const [menu, setMenu] = useState<chat.Msg | null>(null);
  const [reporting, setReporting] = useState<chat.Msg | null>(null);
  const [receipts, setReceipts] = useState<chat.Receipt[]>([]);
  const [reactions, setReactions] = useState<{ message_id: number; user_id: string; emoji: string }[]>([]);
  const [typing, setTyping] = useState<Record<string, number>>({});
  const [note, setNote] = useState<string | null>(null);
  const [keyNotice, setKeyNotice] = useState<string[]>([]);
  const [search, setSearch] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const liveRef = useRef<chat.Live | null>(null);
  const prefs = useLoad(myProfileCached, []);

  const info = meta.data;
  const others = (ppl.data ?? []).filter((p) => p.user_id !== me);
  const nameOf = useCallback((uid: string) => (uid === me ? 'You' : ppl.data?.find((p) => p.user_id === uid)?.name || 'Member'), [me, ppl.data]);
  const title = info?.is_group ? info.name ?? 'Group' : others[0]?.name || 'Chat';
  const request = info?.my_status === 'request';

  const refreshReceipts = useCallback(() => { chat.receipts(id).then(setReceipts).catch(() => {}); }, [id]);
  const refreshReactions = useCallback((list: chat.Msg[]) => { chat.reactionsFor(list.slice(0, 80).map((m) => m.id)).then(setReactions).catch(() => {}); }, []);
  const markSeen = useCallback(() => {
    if (AppState.currentState !== 'active' || request) return;
    chat.mark(id, true).then(() => liveRef.current?.ping()).catch(() => {});
  }, [id, request]);

  useEffect(() => {
    let alive = true;
    chat.history(me, id).then((list) => { if (!alive) return; setMsgs(list); setLoading(false); refreshReactions(list); if (list.length < 40) setOlder('end'); })
      .catch((e: Error) => { if (alive) { setNote(e.message); setLoading(false); } });
    refreshReceipts();
    liveRef.current = chat.live(me, id, {
      onRow: async (row, kind) => {
        const m = await chat.reveal(me, row);
        setMsgs((l) => (kind === 'INSERT' ? (l.some((x) => x.id === m.id) ? l : [m, ...l]) : l.map((x) => (x.id === m.id ? m : x))));
        if (kind === 'INSERT' && row.sender_id !== me) { setTyping((t) => { const n = { ...t }; delete n[row.sender_id]; return n; }); markSeen(); }
        if (kind === 'INSERT' && row.sender_id === me) refreshReceipts();
      },
      onTyping: (u, on) => setTyping((t) => { const n = { ...t }; if (on) n[u] = Date.now(); else delete n[u]; return n; }),
      onReceipt: refreshReceipts,
      onReaction: () => setMsgs((l) => { refreshReactions(l); return l; }),
    });
    markSeen();
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') { markSeen(); refreshReceipts(); } });
    // Expire stale "typing…" flags. Keep the same object when nothing expired, so the whole chat
    // (and every visible bubble) isn't re-rendered every 2 seconds for nothing.
    const tick = setInterval(() => setTyping((t) => {
      const live = Object.entries(t).filter(([, at]) => Date.now() - at < 6000);
      return live.length === Object.keys(t).length ? t : Object.fromEntries(live);
    }), 2000);
    return () => { alive = false; liveRef.current?.stop(); sub.remove(); clearInterval(tick); };
  }, [id, me, markSeen, refreshReceipts, refreshReactions]);

  const loadOlder = async () => {
    if (older !== 'idle' || !msgs.length) return;
    setOlder('loading');
    try {
      const more = await chat.history(me, id, msgs[msgs.length - 1].created_at);
      setMsgs((l) => [...l, ...more.filter((m) => !l.some((x) => x.id === m.id))]);
      setOlder(more.length < 40 ? 'end' : 'idle');
    } catch { setOlder('idle'); }
  };

  const showTypingOthers = prefs.data?.typing_indicators !== false;
  const typers = Object.keys(typing).filter((u) => u !== me);
  const subtitle = typers.length && showTypingOthers ? `${typers.map(nameOf).join(', ')} typing…`
    : info?.is_group ? `${ppl.data?.length ?? '…'} members` : others[0] ? (isOnline(others[0].last_active) ? 'Online' : others[0].last_active ? `Last seen ${ago(others[0].last_active)} ago` : '') : '';

  const run = async (fn: () => Promise<unknown>) => { try { setNote(null); await fn(); } catch (e) { setNote((e as Error).message); } };
  const doSend = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    await run(async () => {
      if (editing) { await chat.edit(me, id, editing.id, { ...(editing.payload ?? { t: 'text' }), b: text }); setEditing(null); }
      else {
        const q = reply?.payload ? { id: reply.id, s: chat.previewOf(reply.payload).slice(0, 120) } : undefined;
        const r = await chat.send(me, id, { t: 'text', b: text, q }, reply?.id);
        if (r.changed.length) setKeyNotice(r.changed);
        setReply(null);
      }
      setDraft('');
      liveRef.current?.typing(false);
    });
    setSending(false);
  };
  const attach = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], base64: true, quality: 0.7, allowsEditing: false, exif: false });
    const a = res.assets?.[0];
    if (res.canceled || !a?.base64) return;
    setSending(true);
    await run(() => chat.sendFile(me, id, { base64: a.base64!, name: a.fileName ?? 'photo.jpg', mime: a.mimeType ?? 'image/jpeg', w: a.width, h: a.height }, draft.trim()));
    setDraft('');
    setSending(false);
  };
  const shareProgress = () => {
    const lv = levelFromXp(totalXp(s)).level;
    run(() => chat.send(me, id, { t: 'progress', b: `Level ${lv} · ${rankOf(s).rank.name} · ${Object.keys(s.achievements).length} achievements`, d: { level: lv } }));
  };

  // Last message of mine that each receipt covers.
  const mineSorted = msgs.filter((m) => m.sender_id === me && m.kind !== 'system');
  const tickFor = (m: chat.Msg) => {
    if (m.sender_id !== me || m.kind === 'system') return null;
    if (mineSorted[0]?.id !== m.id) return null; // only on my latest message, like most messengers
    const others_ = receipts;
    if (!others_.length) return 'sent';
    if (others_.every((r) => r.last_read && r.last_read >= m.created_at)) return 'read';
    if (others_.some((r) => r.last_delivered && r.last_delivered >= m.created_at)) return 'delivered';
    return 'sent';
  };

  const shown = useMemo(() => {
    const q = search?.trim().toLowerCase();
    return q ? msgs.filter((m) => m.payload && chat.previewOf(m.payload).toLowerCase().includes(q)) : msgs;
  }, [msgs, search]);
  const rows: Row_[] = useMemo(() => {
    const out: Row_[] = [];
    shown.forEach((m, i) => {
      out.push({ kind: 'msg', m });
      const next = shown[i + 1];
      if (!next || dayLabel(next.created_at) !== dayLabel(m.created_at)) out.push({ kind: 'day', label: dayLabel(m.created_at), key: `d-${m.id}` });
    });
    return out;
  }, [shown]);

  const pinned = (info?.pinned ?? []).map((p) => msgs.find((m) => m.id === Number(p))).filter(Boolean) as chat.Msg[];
  const menuMine = menu?.sender_id === me;
  const myReaction = (mid: number) => reactions.find((r) => r.message_id === mid && r.user_id === me)?.emoji;
  // Reactions grouped per message once, instead of filtering the whole list for every row on every render.
  const reactionsBy = useMemo(() => {
    const by = new Map<number, typeof reactions>();
    for (const r of reactions) { const l = by.get(r.message_id); if (l) l.push(r); else by.set(r.message_id, [r]); }
    return by;
  }, [reactions]);

  return (
    <View style={{ flex: 1 }}>
      {/* Header */}
      <Row gap={10} style={{ paddingHorizontal: gutter - 6, height: 62, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderStrong }}>
        <IconButton icon="chevL" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/messages' as never))} />
        <Pressable accessibilityRole="button" accessibilityLabel="Chat info" onPress={() => router.push(`/chat-info/${id}` as never)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <PlayerAvatar name={title} crest={info?.is_group ? undefined : others[0]?.crest} size={38} active={info?.is_group ? null : others[0]?.last_active} hideLevel userId={info?.is_group ? null : others[0]?.user_id} groupPhoto={info?.is_group ? info.avatar_path : null} isGroup={!!info?.is_group} />
          <View style={{ flex: 1 }}>
            <Txt v="headingS" numberOfLines={1}>{title}</Txt>
            {!!subtitle && <Txt v="caption" color={typers.length ? colors.accentLight : colors.textTertiary} numberOfLines={1}>{subtitle}</Txt>}
          </View>
        </Pressable>
        <IconButton icon="search" label="Search this chat" onPress={() => setSearch(search === null ? '' : null)} />
      </Row>
      {search !== null && (
        <View style={{ paddingHorizontal: gutter, paddingBottom: 8, gap: 4 }}>
          <TextInput maxFontSizeMultiplier={1.3} autoFocus value={search} onChangeText={setSearch} placeholder="Search loaded messages" placeholderTextColor={colors.textTertiary} style={[type.bodyM, { height: 40, paddingHorizontal: 14, borderRadius: radius.pill, color: colors.textPrimary, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }]} />
          <Txt v="caption" color={colors.textTertiary}>Search runs on this device — the server can’t read your messages.{older !== 'end' ? ' Scroll up to load older ones.' : ''}</Txt>
        </View>
      )}
      {pinned.length > 0 && (
        <Pressable onPress={() => setSearch(chat.previewOf(pinned[0].payload).slice(0, 20))} style={{ marginHorizontal: gutter, marginBottom: 6, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: radius.md, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
          <Icon name="flag" size={14} color={colors.accentLight} />
          <Txt v="bodyS" numberOfLines={1} style={{ flex: 1 }}>Pinned: {chat.previewOf(pinned[0].payload)}</Txt>
          {pinned.length > 1 && <Txt v="caption" color={colors.textTertiary}>+{pinned.length - 1}</Txt>}
        </Pressable>
      )}
      {keyNotice.length > 0 && (
        <Pressable onPress={() => router.push(`/chat-info/${id}` as never)} style={{ marginHorizontal: gutter, marginBottom: 6, padding: 10, borderRadius: radius.md, borderWidth: 1, borderColor: colors.accent, backgroundColor: colors.accentSoft }}>
          <Txt v="bodyS">{keyNotice.map(nameOf).join(', ')} {keyNotice.length > 1 ? 'have' : 'has'} new security keys (new or reset device). Tap to compare safety numbers.</Txt>
        </Pressable>
      )}

      {/* Messages (inverted: newest at the bottom, older load as you scroll up) */}
      {loading ? <ActivityIndicator color={colors.textSecondary} style={{ flex: 1 }} /> : (
        <FlatList
          inverted
          data={rows}
          keyExtractor={(r) => (r.kind === 'msg' ? String(r.m.id) : r.key)}
          contentContainerStyle={{ paddingHorizontal: gutter - 6, paddingVertical: 12, gap: 6 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          onEndReached={loadOlder}
          onEndReachedThreshold={0.3}
          ListFooterComponent={
            <View style={{ gap: 10, paddingBottom: 12 }}>
              {older === 'loading' && <ActivityIndicator color={colors.textTertiary} />}
              {older === 'end' && <E2EEBadge onPress={() => router.push('/security' as never)} />}
              {older === 'end' && msgs.length === 0 && <Txt v="bodyS" color={colors.textTertiary} center>Say hi. Be kind and keep it about the journey.</Txt>}
            </View>
          }
          renderItem={({ item, index }) => item.kind === 'day'
            ? <Txt v="caption" color={colors.textTertiary} center style={{ paddingVertical: 8 }}>{item.label}</Txt>
            : <Bubble m={item.m} me={me} group={!!info?.is_group} nameOf={nameOf} showName={!(rows[index + 1]?.kind === 'msg' && (rows[index + 1] as { m: chat.Msg }).m.sender_id === item.m.sender_id)} tick={tickFor(item.m)}
                reactions={reactionsBy.get(item.m.id) ?? NO_REACTIONS} onLong={() => item.m.kind !== 'system' && !item.m.deleted_at && setMenu(item.m)}
                onReact={(e) => run(async () => { await chat.react(me, item.m.id, myReaction(item.m.id) === e ? null : e); refreshReactions(msgs); })} />}
        />
      )}

      {typers.length > 0 && showTypingOthers && <Txt v="caption" color={colors.textTertiary} style={{ paddingHorizontal: gutter, paddingBottom: 4 }}>{typers.map(nameOf).join(', ')} {typers.length > 1 ? 'are' : 'is'} typing…</Txt>}
      {note && <Txt v="bodyS" color={colors.danger} center style={{ paddingHorizontal: gutter, paddingBottom: 6 }}>{note}</Txt>}

      {request ? (
        <Card style={{ margin: gutter, gap: 10 }}>
          <Txt v="bodyS" color={colors.textSecondary}>{others[0]?.name || 'Someone'} wants to message you. They won’t know you’ve seen this until you accept.</Txt>
          <Button label="Accept" onPress={() => run(async () => { await chat.accept(id); meta.reload(); })} />
          <Row gap={8}>
            <Button label="Block" kind="secondary" style={{ flex: 1 }} onPress={() => run(async () => { if (others[0]) await blockPlayer(others[0].user_id); await chat.leave(id); router.back(); })} />
            <Button label="Delete" kind="ghost" style={{ flex: 1 }} onPress={() => run(async () => { await chat.leave(id); router.back(); })} />
          </Row>
        </Card>
      ) : (
        <>
          {!info?.is_group && (
            <Row gap={8} style={{ paddingHorizontal: gutter, paddingBottom: 4 }}>
              <Pressable onPress={shareProgress} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 30, borderRadius: radius.pill, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
                <Icon name="chart" size={13} color={colors.textSecondary} /><Txt v="caption" color={colors.textSecondary}>Share progress</Txt>
              </Pressable>
            </Row>
          )}
          <Composer value={draft} onChange={setDraft} onSend={doSend} placeholder={editing ? 'Edit message' : 'Message'} onAttach={editing || s.assessment?.age === '13–17' ? undefined : attach} disabled={sending}
            context={editing ? 'Editing message' : reply ? `Replying to ${nameOf(reply.sender_id)}: ${chat.previewOf(reply.payload)}` : null}
            onCancelContext={() => { setReply(null); setEditing(null); setDraft(''); }}
            onTyping={() => { if (prefs.data?.typing_indicators !== false) liveRef.current?.typing(true); }} />
        </>
      )}

      <ActionSheet visible={!!menu} onClose={() => setMenu(null)} title={menu?.payload ? chat.previewOf(menu.payload) : undefined}
        header={menu && !menu.error ? (
          <Row gap={6} style={{ justifyContent: 'space-around', paddingBottom: 8 }}>
            {REACTIONS.slice(0, 4).map(({ id: k, icon, label }) => (
              <Pressable key={k} accessibilityLabel={`React: ${label}`} onPress={() => { const m = menu; setMenu(null); run(async () => { await chat.react(me, m.id, myReaction(m.id) === k ? null : k); refreshReactions(msgs); }); }}
                style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: myReaction(menu.id) === k ? colors.accentSoft : colors.bgElevated }}>
                <Icon name={icon} size={22} color={myReaction(menu.id) === k ? colors.accent : colors.textSecondary} />
              </Pressable>
            ))}
          </Row>
        ) : null}
        actions={menu ? [
          ...(menu.payload ? [{ icon: 'message' as const, label: 'Reply', onPress: () => { setEditing(null); setReply(menu); } }] : []),
          ...(menuMine && menu.payload?.t === 'text' && !menu.legacy ? [{ icon: 'edit' as const, label: 'Edit', onPress: () => { setReply(null); setEditing(menu); setDraft(menu.payload!.b); } }] : []),
          ...((!info?.is_group || info.my_role !== 'member') ? [{ icon: 'flag' as const, label: (info?.pinned ?? []).map(Number).includes(menu.id) ? 'Unpin' : 'Pin', onPress: () => run(async () => { await chat.pin(id, menu.id, !(info?.pinned ?? []).map(Number).includes(menu.id)); meta.reload(); }) }] : []),
          ...(menuMine ? [{ icon: 'x' as const, label: 'Delete for everyone', danger: true, onPress: () => run(() => chat.remove(menu.id)) }] : []),
          ...(!menuMine ? [{ icon: 'ban' as const, label: 'Report', danger: true, onPress: () => setReporting(menu) }] : []),
        ] : []} />
      <ReportSheet visible={!!reporting} onClose={() => setReporting(null)} encryptedText={reporting?.payload ? chat.previewOf(reporting.payload) : null}
        onSubmit={(reason, content) => chat.reportMessage(reporting!.id, reason, content) as Promise<void>} />
    </View>
  );
}

const NO_REACTIONS: { message_id: number; user_id: string; emoji: string }[] = [];

function Bubble({ m, me, group, nameOf, showName = true, tick, reactions, onLong, onReact }: { m: chat.Msg; me: string; group: boolean; nameOf: (u: string) => string; /** Only the first of several messages in a row from one person carries their name. */ showName?: boolean; tick: string | null; reactions: { emoji: string; user_id: string }[]; onLong: () => void; onReact: (e: string) => void }) {
  if (m.kind === 'system') return <Txt v="caption" color={colors.textTertiary} center style={{ paddingVertical: 4 }}>{m.body}</Txt>;
  const mine = m.sender_id === me;
  const p = m.payload;
  const card = p && ['progress', 'achievement', 'challenge'].includes(p.t);
  // Yours: deep steel with white text. Theirs: charcoal. Meta text stays quiet on both.
  const fg = colors.textPrimary;
  const meta = mine ? 'rgba(214, 226, 248, 0.6)' : colors.textTertiary;
  const counts = Object.entries(reactions.reduce<Record<string, number>>((a, r) => { a[r.emoji] = (a[r.emoji] ?? 0) + 1; return a; }, {}));
  return (
    <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '84%', gap: 3 }}>
      {group && !mine && showName && <Txt v="caption" color={colors.textTertiary} style={{ marginLeft: 10 }}>{nameOf(m.sender_id)}</Txt>}
      <Pressable onLongPress={() => { tap(); onLong(); }} delayLongPress={280} accessibilityHint="Long press for options"
        style={{ paddingHorizontal: 12, paddingVertical: 9, borderRadius: 18, borderBottomRightRadius: mine ? 6 : 18, borderBottomLeftRadius: mine ? 18 : 6, backgroundColor: m.deleted_at || m.error ? colors.bgElevated : mine ? MINE : colors.bgSurface, borderWidth: 1, borderColor: card ? tint(colors.steel, 0.6) : mine ? tint(colors.steel, 0.28) : colors.borderSubtle, gap: 6 }}>
        {m.deleted_at ? <Txt v="bodyM" color={colors.textTertiary} style={{ fontStyle: 'italic' }}>Message deleted</Txt>
          : m.error ? <Row gap={6}><Icon name="lock" size={13} color={colors.textTertiary} /><Txt v="bodyS" color={colors.textTertiary} style={{ flexShrink: 1 }}>{m.error}</Txt></Row>
            : p ? (
              <>
                {p.q && <View style={{ borderLeftWidth: 3, borderLeftColor: colors.steel, paddingLeft: 8 }}><Txt v="bodyS" color={colors.textSecondary} numberOfLines={2}>{p.q.s}</Txt></View>}
                {card && <Row gap={6}><Icon name={p.t === 'challenge' ? 'swords' : p.t === 'achievement' ? 'star' : 'chart'} size={13} color={colors.steel} /><Txt v="caption" color={colors.steel}>{p.t === 'challenge' ? 'Challenge' : p.t === 'achievement' ? 'Achievement' : 'Progress card'}</Txt></Row>}
                {(p.t === 'image' || p.t === 'file') && p.f && <Attachment f={p.f} mine={mine} />}
                {!!p.b && <Txt v="bodyL" color={fg} selectable>{p.b}</Txt>}
                {typeof p.d?.post === 'number' && (
                  <Pressable accessibilityRole="link" onPress={() => router.push(`/activity/${p.d!.post}` as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 2 }}>
                    <Icon name="image" size={14} color={colors.steel} /><Txt v="bodyMStrong" color={colors.steel}>View post</Txt>
                  </Pressable>
                )}
              </>
            ) : null}
        <Row gap={4} style={{ alignSelf: 'flex-end' }}>
          {m.legacy && <Txt v="caption" color={meta}>not encrypted ·</Txt>}
          {m.edited_at && !m.deleted_at && <Txt v="caption" color={meta}>edited ·</Txt>}
          <Txt v="caption" color={m.deleted_at || m.error ? colors.textTertiary : meta}>{timeOf(m.created_at)}</Txt>
          {tick && <Txt v="caption" color={tick === 'read' ? colors.steel : meta} accessibilityLabel={tick}>{tick === 'sent' ? '✓' : '✓✓'}</Txt>}
        </Row>
      </Pressable>
      {counts.length > 0 && (
        <Row gap={4} style={{ alignSelf: mine ? 'flex-end' : 'flex-start' }}>
          {counts.map(([e, n]) => (
            <Pressable key={e} onPress={() => onReact(e)} style={{ flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 7, height: 22, borderRadius: 11, backgroundColor: reactions.some((r) => r.emoji === e && r.user_id === me) ? colors.accentSoft : colors.bgElevated, borderWidth: 1, borderColor: colors.glassBorder }}>
              <Icon name={reactionIcon(e)} size={12} color={colors.textSecondary} />{n > 1 && <Txt v="caption" color={colors.textSecondary}>{n}</Txt>}
            </Pressable>
          ))}
        </Row>
      )}
    </View>
  );
}

function Attachment({ f, mine }: { f: NonNullable<Payload['f']>; mine: boolean }) {
  const [uri, setUri] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  const image = f.mime.startsWith('image/');
  useEffect(() => { if (image) chat.loadFile(f).then(setUri).catch((e: Error) => setErr(e.message)); }, [f, image]);
  if (!image) return <Row gap={8}><Icon name="share" size={16} color={mine ? colors.steel : colors.textSecondary} /><Txt v="bodyM" color={colors.textPrimary}>{f.name} · {Math.ceil(f.size / 1024)} KB</Txt></Row>;
  const ratio = f.w && f.h ? Math.max(0.6, Math.min(1.6, f.w / f.h)) : 1.2;
  return (
    <>
      <Pressable accessibilityLabel="Open photo" onPress={() => uri && setFull(true)} style={{ width: 220, aspectRatio: ratio, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.bgRaised, alignItems: 'center', justifyContent: 'center' }}>
        {uri ? <Image source={{ uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" /> : err ? <Txt v="caption" color={colors.textTertiary}>{err}</Txt> : <ActivityIndicator color={colors.textTertiary} />}
      </Pressable>
      <Modal visible={full} transparent animationType="fade" onRequestClose={() => setFull(false)}>
        <Pressable accessibilityLabel="Close photo" onPress={() => setFull(false)} style={{ flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' }}>
          {uri && <Image source={{ uri }} style={{ width: '100%', height: '80%' }} contentFit="contain" />}
        </Pressable>
      </Modal>
    </>
  );
}
