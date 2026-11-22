import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Icon } from '@/components/icon';
import { AREA_ICON, AREA_LABEL } from '@/components/transformation';
import { Button, Card, Chip, Row, Screen, success, tap, Toggle, TopBar, Txt } from '@/components/ui';
import { categoryById } from '@/data/habits';
import { dateKey } from '@/lib/dates';
import { isArchived } from '@/lib/habits';
import { pickMedia, removeMedia, type Picked } from '@/lib/media';
import { isDone, useApp, type PhotoAngle, type Proof, type ProofArea } from '@/store/app';
import { colors, radius, type } from '@/theme';

type Kind = Proof['kind'];
const KINDS: { id: Kind; label: string; icon: 'image' | 'play' | 'note' | 'chart' | 'lock' }[] = [
  { id: 'photo', label: 'Photo', icon: 'image' },
  { id: 'video', label: 'Video', icon: 'play' },
  { id: 'note', label: 'Reflection', icon: 'note' },
  { id: 'number', label: 'Number', icon: 'chart' },
  { id: 'journal', label: 'Private journal', icon: 'lock' },
];
const UNITS = ['pages', 'minutes', 'reps', 'km', 'kg', 'hours', 'chapters'];
const ANGLES: PhotoAngle[] = ['front', 'side', 'back', 'face'];
const goBack = () => { if (router.canGoBack()) router.back(); else router.replace('/transformation' as never); };

const areaOf = (pillar?: string): ProofArea => (pillar === 'body' ? 'body' : pillar === 'mind' ? 'mind' : pillar === 'discipline' || pillar === 'growth' ? 'skills' : 'other');

/**
 * Show Your Work: record what you actually did. Nothing here is required, nothing earns XP by
 * itself, and everything is private unless you switch it on.
 */
export default function NewProof() {
  const params = useLocalSearchParams<{ habitId?: string; kind?: Kind; angle?: PhotoAngle; area?: ProofArea }>();
  const s = useApp();
  const today = dateKey();
  const doneToday = s.habits.filter((h) => !isArchived(h) && isDone(s, h.id, today));
  const [habitId, setHabitId] = useState<string | undefined>(params.habitId);
  const habit = s.habits.find((h) => h.id === habitId);
  const [kind, setKind] = useState<Kind>(params.kind ?? (params.angle ? 'photo' : 'photo'));
  const [area, setArea] = useState<ProofArea>(params.area ?? (params.angle ? 'body' : areaOf(habit?.pillar)));
  const [angle, setAngle] = useState<PhotoAngle | undefined>(params.angle);
  const [media, setMedia] = useState<Picked | null>(null);
  const [text, setText] = useState('');
  const [value, setValue] = useState('');
  const [unit, setUnit] = useState(habit && categoryById(habit.category)?.id === 'reading' ? 'pages' : 'minutes');
  // Body and face photos, journals and private habits can't be shared from here.
  const sensitive = kind === 'journal' || !!angle || area === 'body' || !!habit?.private || habit?.pillar === 'spirit';
  const [share, setShare] = useState(false);
  const minor = s.assessment?.age === '13–17';

  const pick = async (source: 'camera' | 'library') => {
    const m = await pickMedia(source, kind === 'video' ? ['videos'] : ['images']);
    if (m) { if (media) removeMedia(media.uri); setMedia(m); }
  };
  const valid = (kind === 'photo' || kind === 'video') ? !!media : kind === 'number' ? Number(value) > 0 : text.trim().length > 0;
  const save = () => {
    success();
    s.addProof({ kind, area, habitId, angle: kind === 'photo' ? angle : undefined, uri: media?.uri, text: text.trim() || undefined, value: kind === 'number' ? Number(value) : undefined, unit: kind === 'number' ? unit : undefined, visibility: share && !sensitive ? 'friends' : 'private' });
    goBack();
  };
  const cancel = () => { if (media) removeMedia(media.uri); goBack(); };

  return (
    <Screen footer={<Button label="Save proof" disabled={!valid} onPress={save} />}>
      <TopBar title={angle ? `${angle[0].toUpperCase()}${angle.slice(1)} photo` : 'Show your work'} right={<Pressable onPress={cancel} hitSlop={8}><Txt v="bodyS" color={colors.textSecondary}>Cancel</Txt></Pressable>} />

      {!angle && (
        <>
          <Txt v="bodyS" color={colors.textSecondary}>For</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label="Anything else" selected={!habitId} onPress={() => setHabitId(undefined)} />
            {[...doneToday, ...(habit && !doneToday.includes(habit) ? [habit] : [])].map((h) => <Chip key={h.id} label={h.title} selected={habitId === h.id} onPress={() => { setHabitId(h.id); setArea(areaOf(h.pillar)); }} />)}
          </View>
          <Txt v="bodyS" color={colors.textSecondary}>Type of proof</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {KINDS.map((k) => (
              <Pressable key={k.id} onPress={() => { tap(); setKind(k.id); setMedia(null); }} accessibilityState={{ selected: kind === k.id }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: kind === k.id ? colors.accentSoft : colors.glassCard, borderWidth: 1, borderColor: kind === k.id ? colors.accent : colors.glassBorder }}>
                <Icon name={k.icon} size={14} color={kind === k.id ? colors.accent : colors.textSecondary} /><Txt v="bodyS" color={kind === k.id ? colors.textPrimary : colors.textSecondary}>{k.label}</Txt>
              </Pressable>
            ))}
          </View>
        </>
      )}

      {angle && (
        <Row gap={8}>{ANGLES.map((a) => <Chip key={a} label={`${a[0].toUpperCase()}${a.slice(1)}`} selected={angle === a} onPress={() => setAngle(a)} />)}</Row>
      )}

      {(kind === 'photo' || kind === 'video') && (minor && (angle || area === 'body') ? (
        <Card><Txt v="bodyS" color={colors.textSecondary}>Body and face progress photos are turned off for under-18 accounts. Record a note or a number instead.</Txt></Card>
      ) : (
        <View style={{ gap: 10 }}>
          {media ? (
            <View style={{ borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.bgElevated }}>
              {media.kind === 'image' ? <Image source={{ uri: media.uri }} style={{ width: '100%', aspectRatio: angle ? 3 / 4 : 1 }} contentFit="cover" /> : (
                <View style={{ height: 180, alignItems: 'center', justifyContent: 'center', gap: 6 }}><Icon name="play" size={36} color={colors.textSecondary} /><Txt v="bodyS" color={colors.textSecondary}>Video ready</Txt></View>
              )}
            </View>
          ) : (
            <View style={{ height: 180, borderRadius: radius.xl, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <Icon name={kind === 'video' ? 'play' : 'image'} size={30} color={colors.textTertiary} />
              <Txt v="bodyS" color={colors.textTertiary}>{angle ? 'Same spot, same light, same pose as last time' : kind === 'video' ? 'Up to 30 seconds' : 'Workout, desk, page, plate…'}</Txt>
            </View>
          )}
          <Row gap={8}>
            <Button label="Camera" kind="secondary" icon="image" style={{ flex: 1, height: 46 }} onPress={() => pick('camera')} />
            <Button label="Library" kind="secondary" style={{ flex: 1, height: 46 }} onPress={() => pick('library')} />
          </Row>
        </View>
      ))}

      {kind === 'number' && (
        <View style={{ gap: 10 }}>
          <TextInput value={value} onChangeText={(t) => setValue(t.replace(/[^0-9.]/g, ''))} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={colors.textTertiary}
            style={[type.hudXL, { color: colors.textPrimary, textAlign: 'center', paddingVertical: 10, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }]} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{UNITS.map((u) => <Chip key={u} label={u} selected={unit === u} onPress={() => setUnit(u)} />)}</View>
        </View>
      )}

      <TextInput value={text} onChangeText={setText} multiline placeholder={kind === 'journal' ? 'Write freely. Only you will ever see this.' : kind === 'note' ? 'What did you do? How did it feel?' : 'Caption (optional)'} placeholderTextColor={colors.textTertiary}
        style={[type.bodyM, { color: colors.textPrimary, minHeight: kind === 'note' || kind === 'journal' ? 140 : 60, padding: 14, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder, textAlignVertical: 'top' }]} />

      {!angle && (
        <>
          <Txt v="bodyS" color={colors.textSecondary}>Area</Txt>
          <Row gap={8}>{(['body', 'mind', 'skills', 'other'] as ProofArea[]).map((a) => <Chip key={a} label={AREA_LABEL[a]} selected={area === a} onPress={() => setArea(a)} />)}</Row>
        </>
      )}

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Icon name={share && !sensitive ? 'users' : 'lock'} size={18} color={colors.textSecondary} />
        <View style={{ flex: 1 }}>
          <Txt v="bodyMStrong">{share && !sensitive ? 'Share the words with friends' : 'Private'}</Txt>
          <Txt v="caption" color={colors.textTertiary}>{sensitive ? 'Body photos, journals and private habits always stay private.' : 'Photos and videos never leave this device. Friends would only see a short line of text.'}</Txt>
        </View>
        {!sensitive && <Toggle value={share} onChange={setShare} label="Share with friends" />}
      </Card>
      <Row gap={6}><Icon name={AREA_ICON[area]} size={12} color={colors.textTertiary} /><Txt v="caption" color={colors.textTertiary}>Proof adds to your timeline. XP comes from showing up, not from uploads.</Txt></Row>
    </Screen>
  );
}
