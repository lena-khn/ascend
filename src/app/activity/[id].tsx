import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Loading, PlayerAvatar, SignedIn } from '@/components/social';
import { Button, Card, Input, Row, Screen, TopBar, Txt } from '@/components/ui';
import { addComment, ago, fetchComments, useLoad } from '@/lib/social';
import { colors } from '@/theme';

/** Comments on one activity post. */
export default function ActivityComments() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen>
      <TopBar title="Comments" />
      <SignedIn>{(me) => <Thread id={Number(id)} me={me} />}</SignedIn>
    </Screen>
  );
}

function Thread({ id, me }: { id: number; me: string }) {
  const c = useLoad(() => fetchComments(id), [id]);
  const [text, setText] = useState('');
  return (
    <>
      {c.loading ? <Loading /> : c.error ? <Loading error={c.error} /> : (c.data ?? []).length === 0 ? <Txt v="bodyS" color={colors.textTertiary} center>No comments yet. Be the first to cheer them on.</Txt> : (
        <View style={{ gap: 10 }}>
          {c.data!.map((x) => (
            <Row key={x.id} gap={10} style={{ alignItems: 'flex-start' }}>
              <PlayerAvatar name={x.name} size={32} />
              <View style={{ flex: 1 }}><Row gap={6}><Txt v="bodyMStrong">{x.user_id === me ? 'You' : x.name}</Txt><Txt v="caption" color={colors.textTertiary}>{ago(x.created_at)}</Txt></Row><Txt v="bodyM">{x.body}</Txt></View>
            </Row>
          ))}
        </View>
      )}
      <Card>
        <Input label="Add a comment" value={text} onChangeText={setText} placeholder="Huge. Keep going!" />
        <Button label="Comment" disabled={!text.trim()} onPress={async () => { if (await addComment(me, id, text.trim())) { setText(''); c.reload(); } }} />
      </Card>
    </>
  );
}
