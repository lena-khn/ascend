import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';

import { Option, Tray } from '@/components/choice';
import { Icon } from '@/components/icon';
import { AREA_LABEL } from '@/components/transformation';
import { Button, Card, Row, Screen, success, tap, Toggle, TopBar, Txt } from '@/components/ui';
import { categoryById } from '@/data/habits';
import { dateKey } from '@/lib/dates';
import { isArchived } from '@/lib/habits';
import { pickMedia, removeMedia, type Picked } from '@/lib/media';
import { isDone, useApp, type PhotoAngle, type Proof, type ProofArea } from '@/store/app';
import { colors, fonts, radius, type } from '@/theme';

type Kind = Proof['kind'];
const KINDS: { id: Kind; label: string }[] = [
  { id: 'photo', label: 'Photo' },
  { id: 'video', label: 'Video' },
  { id: 'note', label: 'Note' },
  { id: 'number', label: 'Number' },
  { id: 'journal', label: 'Journal' },
];
const cap = (x: string) => x[0].toUpperCase() + x.slice(1);

/** A one-line pill for horizontal lists; long names are cut with … instead of overflowing. */
function Pill({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={label}
      style={{ maxWidth: 220, height: 38, justifyContent: 'center', paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, borderColor: on ? colors.accent : colors.glassBorder, backgroundColor: on ? colors.accent : colors.glassCard }}>
      <Txt v="bodyS" numberOfLines={1} maxFontSizeMultiplier={1.15} color={on ? colors.textOnAccent : colors.textPrimary} style={{ fontFamily: on ? fonts.semibold : fonts.medium }}>{label}</Txt>
    </Pressable>
  );
}

function Heading({ children }: { children: string }) {
  return <Txt v="headingS" style={{ marginTop: 4 }}>{children}</Txt>;
}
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
          <Heading>For</Heading>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
            <Pill label="Anything" on={!habitId} onPress={() => setHabitId(undefined)} />
            {[...doneToday, ...(habit && !doneToday.includes(habit) ? [habit] : [])].map((h) => <Pill key={h.id} label={h.title} on={habitId === h.id} onPress={() => { setHabitId(h.id); setArea(areaOf(h.pillar)); }} />)}
          </ScrollView>
          <Heading>Type</Heading>
          <Tray>{KINDS.map((k) => <Option key={k.id} label={k.label} on={kind === k.id} onPress={() => { setKind(k.id); setMedia(null); }} />)}</Tray>
        </>
      )}

      {angle && (
        <Tray>{ANGLES.map((a) => <Option key={a} label={cap(a)} on={angle === a} onPress={() => setAngle(a)} />)}</Tray>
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
            <View style={{ height: 160, borderRadius: radius.xl, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 }}>
              <Txt v="bodyS" color={colors.textTertiary} center>{angle ? 'Same spot, same light, same pose as last time.' : kind === 'video' ? 'Up to 30 seconds.' : 'Your workout, desk, page or plate.'}</Txt>
            </View>
          )}
          <Row gap={8}>
            <Button label="Camera" kind="secondary" style={{ flex: 1, height: 46 }} onPress={() => pick('camera')} />
            <Button label="Library" kind="secondary" style={{ flex: 1, height: 46 }} onPress={() => pick('library')} />
          </Row>
        </View>
      ))}

      {kind === 'number' && (
        <View style={{ gap: 10 }}>
          <TextInput maxFontSizeMultiplier={1.3} value={value} onChangeText={(t) => setValue(t.replace(/[^0-9.]/g, ''))} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={colors.textTertiary}
            style={[type.hudXL, { color: colors.textPrimary, textAlign: 'center', paddingVertical: 10, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }]} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
            {UNITS.map((u) => <Pill key={u} label={u} on={unit === u} onPress={() => setUnit(u)} />)}
          </ScrollView>
        </View>
      )}

      <TextInput maxFontSizeMultiplier={1.3} value={text} onChangeText={setText} multiline placeholder={kind === 'journal' ? 'Write freely. Only you will ever see this.' : kind === 'note' ? 'What did you do? How did it feel?' : 'Caption (optional)'} placeholderTextColor={colors.textTertiary}
        style={[type.bodyM, { color: colors.textPrimary, minHeight: kind === 'note' || kind === 'journal' ? 140 : 60, padding: 14, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder, textAlignVertical: 'top' }]} />

      {!angle && (
        <>
          <Heading>Area</Heading>
          <Tray>{(['body', 'mind', 'skills', 'other'] as ProofArea[]).map((a) => <Option key={a} label={AREA_LABEL[a]} on={area === a} onPress={() => setArea(a)} />)}</Tray>
        </>
      )}

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="bodyMStrong">{share && !sensitive ? 'Share the words with friends' : 'Private'}</Txt>
          <Txt v="bodyS" color={colors.textTertiary}>{sensitive ? 'Body photos, journals and private habits always stay private.' : 'Photos and videos never leave this device. Friends would only see a short line of text.'}</Txt>
        </View>
        {!sensitive && <Toggle value={share} onChange={setShare} label="Share with friends" />}
      </Card>
      <Txt v="caption" color={colors.textTertiary} center>Proof adds to your timeline. XP comes from showing up, not from uploads.</Txt>
    </Screen>
  );
}
