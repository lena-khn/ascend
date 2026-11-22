import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Alert, Platform, View } from 'react-native';

import { Icon } from '@/components/icon';
import { AREA_LABEL } from '@/components/transformation';
import { Button, Card, Empty, Row, Screen, TopBar, Txt } from '@/components/ui';
import { prettyDate } from '@/lib/dates';
import { useApp } from '@/store/app';
import { colors, radius } from '@/theme';

function confirm(title: string, body: string, run: () => void) {
  if (Platform.OS === 'web') { if (window.confirm(`${title}\n\n${body}`)) run(); return; }
  Alert.alert(title, body, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: run }]);
}

function Video({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => { p.loop = false; });
  return <VideoView player={player} style={{ width: '100%', aspectRatio: 9 / 16, maxHeight: 520, borderRadius: radius.xl, backgroundColor: '#000' }} nativeControls contentFit="contain" />;
}

/** One piece of proof, full size. Delete removes the file from the device too. */
export default function ProofView() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useApp();
  const p = s.proofs.find((x) => x.id === id);
  if (!p) return <Screen><TopBar /><Empty icon="image" title="Not found" body="This entry was deleted." /></Screen>;
  const habit = p.habitId ? s.habits.find((h) => h.id === p.habitId) : undefined;
  const sensitive = p.kind === 'journal' || !!p.angle || p.area === 'body' || !!habit?.private;

  return (
    <Screen footer={<Button label="Delete" kind="ghost" icon="trash" onPress={() => confirm('Delete this entry?', p.uri ? 'The photo or video is removed from this device for good.' : 'This can’t be undone.', () => { s.removeProof(p.id); if (router.canGoBack()) router.back(); else router.replace('/transformation' as never); })} />}>
      <TopBar title={prettyDate(p.date)} />
      {p.kind === 'photo' && p.uri && <Image source={{ uri: p.uri }} style={{ width: '100%', aspectRatio: p.angle ? 3 / 4 : 1, borderRadius: radius.xl }} contentFit="cover" />}
      {p.kind === 'video' && p.uri && <Video uri={p.uri} />}
      {p.kind === 'number' && <Card style={{ alignItems: 'center' }}><Txt v="hudXL">{p.value}</Txt><Txt v="bodyM" color={colors.textSecondary}>{p.unit}</Txt></Card>}
      {p.text && <Txt v="bodyL">{p.text}</Txt>}
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        <Txt v="bodyS" color={colors.textTertiary}>{AREA_LABEL[p.area]}{p.angle ? ` · ${p.angle} photo` : ''}{habit ? ` · ${habit.title}` : ''} · {new Date(p.at).toTimeString().slice(0, 5)}</Txt>
      </Row>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Icon name={p.visibility === 'friends' ? 'users' : 'lock'} size={18} color={colors.textSecondary} />
        <View style={{ flex: 1 }}>
          <Txt v="bodyMStrong">{p.visibility === 'friends' ? 'Shared with friends (text only)' : 'Private'}</Txt>
          <Txt v="caption" color={colors.textTertiary}>{sensitive ? 'This kind of entry always stays private.' : 'Media never leaves this device.'}</Txt>
        </View>
        {p.visibility === 'friends' && <Button label="Make private" kind="secondary" style={{ height: 36 }} onPress={() => s.updateProof(p.id, { visibility: 'private' })} />}
      </Card>
    </Screen>
  );
}
