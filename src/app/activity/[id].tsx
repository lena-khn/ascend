import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionSheet, Composer, EditTextSheet, ReportSheet } from '@/components/chat-ui';
import { PostCard } from '@/components/feed';
import { Loading, PlayerAvatar, SignedIn } from '@/components/social';
import { TopBar, Txt } from '@/components/ui';
import { addComment, ago, deleteComment, editComment, fetchComments, fetchPost, report, useLoad, type Comment } from '@/lib/social';
import { colors, gutter } from '@/theme';

/** One post with threaded replies. */
export default function ActivityThread() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bgBase, paddingTop: insets.top + 8 }}>
      <View style={{ paddingHorizontal: gutter }}><TopBar title="Post" /></View>
      <SignedIn>{(me) => <Thread id={Number(id)} me={me} />}</SignedIn>
    </View>
  );
}

function Thread({ id, me }: { id: number; me: string }) {
  const post = useLoad(() => fetchPost(id), [id]);
  const c = useLoad(() => fetchComments(id), [id]);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  const [menu, setMenu] = useState<Comment | null>(null);
  const [reporting, setReporting] = useState<Comment | null>(null);
  const [editing, setEditing] = useState<Comment | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const top = (c.data ?? []).filter((x) => !x.parent_id);
  const kids = (pid: number) => (c.data ?? []).filter((x) => x.parent_id === pid);

  const item = (x: Comment, nested = false) => (
    <Pressable key={x.id} onLongPress={() => setMenu(x)} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginLeft: nested ? 42 : 0 }}>
      <PlayerAvatar name={x.name} size={nested ? 26 : 32} hideLevel userId={x.user_id} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="bodyMStrong">{x.user_id === me ? 'You' : x.name} <Txt v="caption" color={colors.textTertiary}>{ago(x.created_at)}{x.edited_at ? ' · edited' : ''}</Txt></Txt>
        <Txt v="bodyM" selectable>{x.body}</Txt>
        <View style={{ flexDirection: 'row', gap: 16 }}>
          <Pressable hitSlop={6} onPress={() => setReplyTo(x.parent_id ? (c.data ?? []).find((p) => p.id === x.parent_id) ?? x : x)}><Txt v="caption" color={colors.textTertiary}>Reply</Txt></Pressable>
          <Pressable hitSlop={6} accessibilityLabel="Reply options" onPress={() => setMenu(x)}><Txt v="caption" color={colors.textTertiary}>{x.user_id === me ? 'Edit · Delete' : 'More'}</Txt></Pressable>
        </View>
      </View>
    </Pressable>
  );

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: 20, gap: 14 }} keyboardShouldPersistTaps="handled">
        {post.loading ? <Loading /> : post.data ? <PostCard a={post.data} me={me} onChange={post.reload} detail /> : <Loading error="This post isn’t available." />}
        {post.data && <View style={{ height: 1, backgroundColor: colors.borderSubtle, marginTop: 4 }} />}
        {post.data && <Txt v="headingS">Comments{top.length ? ` · ${(c.data ?? []).length}` : ''}</Txt>}
        {c.loading ? <Loading /> : top.length === 0 ? <Txt v="bodyS" color={colors.textTertiary} center>No comments yet. Be the first to help or cheer them on.</Txt> : (
          <View style={{ gap: 14 }}>{top.map((x) => <View key={x.id} style={{ gap: 10 }}>{item(x)}{kids(x.id).map((k) => item(k, true))}</View>)}</View>
        )}
        {err && <Txt v="bodyS" color={colors.danger} center>{err}</Txt>}
      </ScrollView>
      {post.data && (
        <Composer value={text} onChange={setText} placeholder={replyTo ? `Reply to ${replyTo.name}` : 'Add a comment…'} maxLength={500}
          context={replyTo ? `Replying to ${replyTo.user_id === me ? 'yourself' : replyTo.name}` : null} onCancelContext={() => setReplyTo(null)}
          onSend={async () => { try { setErr(null); await addComment(me, id, text.trim(), replyTo?.id ?? null); setText(''); setReplyTo(null); c.reload(); } catch (e) { setErr((e as Error).message); } }} />
      )}
      <ActionSheet visible={!!menu} onClose={() => setMenu(null)} title={menu?.body} actions={menu ? (menu.user_id === me
        ? [{ icon: 'edit', label: 'Edit', onPress: () => setEditing(menu) }, { icon: 'x', label: 'Delete', danger: true, onPress: async () => { await deleteComment(menu.id); c.reload(); } }]
        : [{ icon: 'message', label: 'Reply', onPress: () => setReplyTo(menu) }, { icon: 'ban', label: 'Report', danger: true, onPress: () => setReporting(menu) }]) : []} />
      <EditTextSheet visible={!!editing} onClose={() => setEditing(null)} title="Edit reply" initial={editing?.body ?? ''} onSave={async (t) => { await editComment(editing!.id, t); c.reload(); }} />
      <ReportSheet visible={!!reporting} onClose={() => setReporting(null)} onSubmit={(reason) => report('comment', reporting!.id, null, reason) as Promise<void>} />
    </View>
  );
}
