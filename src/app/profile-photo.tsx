import { Image } from 'expo-image';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, PanResponder, Platform, Pressable, useWindowDimensions, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { CHARACTER_AVATAR, Loading, PlayerAvatar, SignedIn } from '@/components/social';
import { Button, Row, Screen, SectionHeader, tap, TopBar, Txt } from '@/components/ui';
import { removeAvatar, setAvatarMode, uploadAvatar, useMyPictures, type AvatarMode } from '@/lib/avatars';
import { useAuth } from '@/lib/session';
import { useApp } from '@/store/app';
import { colors, radius, tint } from '@/theme';

const OK_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
const MAX_SOURCE = 25 * 1024 * 1024;

/**
 * Your social picture. Two identities, kept separately: an uploaded photo and your ASCEND character.
 * Choose which one people see in Community (posts, chats, groups, rankings, friends, search,
 * notifications, your profile). Changing or removing the photo never touches your character.
 */
export default function ProfilePhoto() {
  return (
    <Screen>
      <TopBar title="Profile picture" />
      <SignedIn>{(me) => <Editor me={me} />}</SignedIn>
    </Screen>
  );
}

type Picked = { uri: string; w: number; h: number };

function Editor({ me }: { me: string }) {
  const pics = useMyPictures(me);
  const name = useAuth().profile?.name || useApp.getState().profile.name || 'You';
  const minor = useApp((s) => s.assessment?.age === '13–17');
  const [picked, setPicked] = useState<Picked | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  if (!pics) return <Loading />;
  if (picked) return <Cropper src={picked} name={name} onCancel={() => setPicked(null)} onSave={async (full, thumb) => {
    setBusy('Saving…'); setMsg(null);
    try { await uploadAvatar(me, full, thumb); setPicked(null); setMsg({ ok: true, text: 'Saved. Your photo is now your picture in Community.' }); }
    catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    setBusy(null);
  }} busy={busy} error={msg && !msg.ok ? msg.text : null} />;

  const choose = async (source: 'library' | 'camera') => {
    setMsg(null);
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) { setMsg({ ok: false, text: 'Camera access is off. Allow it in your phone’s settings, or choose from your gallery.' }); return; }
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, allowsEditing: false, exif: false };
    const r = source === 'camera' ? await ImagePicker.launchCameraAsync({ ...opts, cameraType: ImagePicker.CameraType.front }) : await ImagePicker.launchImageLibraryAsync(opts);
    const a = r.assets?.[0];
    if (r.canceled || !a) return;
    if (a.mimeType && !OK_TYPES.includes(a.mimeType.toLowerCase())) { setMsg({ ok: false, text: 'Please choose a JPEG, PNG or WebP picture.' }); return; }
    if (a.fileSize && a.fileSize > MAX_SOURCE) { setMsg({ ok: false, text: 'That picture is over 25 MB. Choose a smaller one.' }); return; }
    if (!a.width || !a.height) { setMsg({ ok: false, text: 'Couldn’t read that picture. Try another one.' }); return; }
    setPicked({ uri: a.uri, w: a.width, h: a.height });
  };

  const mode = async (m: AvatarMode) => {
    if (m === 'photo' && !pics.path) { choose('library'); return; }
    tap(); setBusy('mode'); setMsg(null);
    try { await setAvatarMode(me, m); } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    setBusy(null);
  };

  return (
    <>
      <View style={{ alignItems: 'center', gap: 10, paddingTop: 4 }}>
        <PlayerAvatar name={name} userId={me} size={120} hideLevel />
        <Txt v="headingM">{name}</Txt>
        <Txt v="bodyS" color={colors.textTertiary} center>This is how you appear to others in Community.</Txt>
      </View>

      <SectionHeader title="Show as my picture" />
      <Row gap={10}>
        <ModeCard on={pics.mode === 'photo'} label="My photo" sub={pics.path ? 'Your uploaded photo' : minor ? 'Not available under 18' : 'Upload one first'} disabled={minor && !pics.path} onPress={() => mode('photo')}
          art={pics.photo ? <Image source={{ uri: pics.photo }} style={{ width: '100%', height: '100%' }} contentFit="cover" /> : <Icon name="image" size={26} color={colors.textTertiary} />} />
        <ModeCard on={pics.mode === 'character'} label="My character" sub="Kael, with your frame and aura" onPress={() => mode('character')}
          art={<Image source={CHARACTER_AVATAR} style={{ width: '100%', height: '100%' }} contentFit="cover" />} />
      </Row>
      {busy === 'mode' && <ActivityIndicator color={colors.textTertiary} />}

      {minor ? (
        <Txt v="bodyS" color={colors.textTertiary}>Photo uploads are off for members under 18. Your character is your picture.</Txt>
      ) : (
        <>
          <SectionHeader title="Photo" />
          <View style={{ borderRadius: radius.xl, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderSubtle, overflow: 'hidden' }}>
            <ActionRow icon="image" label={pics.path ? 'Choose a new photo' : 'Upload from gallery'} onPress={() => choose('library')} />
            {Platform.OS !== 'web' && <ActionRow icon="smile" label="Take a photo" onPress={() => choose('camera')} divider />}
            {pics.path && <ActionRow icon="trash" label="Remove photo" danger divider onPress={async () => {
              setBusy('remove'); setMsg(null);
              try { await removeAvatar(me); setMsg({ ok: true, text: pics.mode === 'photo' ? 'Photo removed. You’re shown with the default picture until you upload another or choose your character.' : 'Photo removed. Your character is unchanged.' }); }
              catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
              setBusy(null);
            }} />}
          </View>
          <Txt v="caption" color={colors.textTertiary}>JPEG, PNG or WebP. It’s cropped to a circle and compressed on your phone before upload. Your photo is stored privately: only people who can see your profile can see it, and it’s hidden from anyone you block.</Txt>
        </>
      )}
      {busy === 'remove' && <ActivityIndicator color={colors.textTertiary} />}
      {msg && <Txt v="bodyS" color={msg.ok ? colors.success : colors.danger} center>{msg.text}</Txt>}
      <Txt v="caption" color={colors.textTertiary}>Your character, level and cosmetics stay the same whichever picture you choose.</Txt>
    </>
  );
}

function ModeCard({ on, label, sub, art, onPress, disabled }: { on: boolean; label: string; sub: string; art: React.ReactNode; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected: on, disabled }} accessibilityLabel={`${label}. ${sub}`} disabled={disabled} onPress={onPress}
      style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 8, padding: 14, borderRadius: radius.xl, backgroundColor: on ? colors.accentSoft : colors.glassCard, borderWidth: 1.5, borderColor: on ? colors.steel : colors.glassBorder, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 })}>
      <View style={{ width: 64, height: 64, borderRadius: 32, overflow: 'hidden', backgroundColor: colors.bgRaised, alignItems: 'center', justifyContent: 'center' }}>{art}</View>
      <Txt v="bodyMStrong" center numberOfLines={1}>{label}</Txt>
      <Txt v="caption" color={colors.textTertiary} center numberOfLines={2}>{sub}</Txt>
      <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: on ? 6 : 1.5, borderColor: on ? colors.steel : colors.borderStrong }} />
    </Pressable>
  );
}

function ActionRow({ icon, label, onPress, danger, divider }: { icon: IconName; label: string; onPress: () => void; danger?: boolean; divider?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingHorizontal: 16, borderTopWidth: divider ? 1 : 0, borderColor: colors.borderSubtle, backgroundColor: pressed ? colors.bgElevated : 'transparent' })}>
      <Icon name={icon} size={18} color={danger ? colors.danger : colors.textSecondary} />
      <Txt v="bodyMStrong" color={danger ? colors.danger : colors.textPrimary} style={{ flex: 1 }}>{label}</Txt>
      <Icon name="chevR" size={14} color={colors.textTertiary} />
    </Pressable>
  );
}

const MAX_ZOOM = 4;

/** Crop and reposition: drag to move, pinch or +/− to zoom, live preview at real sizes, then save. */
function Cropper({ src, name, onCancel, onSave, busy, error }: { src: Picked; name: string; onCancel: () => void; onSave: (full: string, thumb: string) => void; busy: string | null; error: string | null }) {
  const { width } = useWindowDimensions();
  const F = Math.min(width - 40, 320);              // the crop circle
  const base = F / Math.min(src.w, src.h);           // "cover" scale at zoom 1
  const [z, setZ] = useState(1);
  const [t, setT] = useState({ x: 0, y: 0 });
  const [work, setWork] = useState(false);
  const [prep, setPrep] = useState<string | null>(null);
  const st = useRef({ z: 1, t: { x: 0, y: 0 }, start: { x: 0, y: 0 }, z0: 1, d0: 0 });
  useEffect(() => { st.current.z = z; st.current.t = t; }, [z, t]);

  const clamp = (p: { x: number; y: number }, zoom: number) => {
    const mx = Math.max(0, (src.w * base * zoom - F) / 2), my = Math.max(0, (src.h * base * zoom - F) / 2);
    return { x: Math.max(-mx, Math.min(mx, p.x)), y: Math.max(-my, Math.min(my, p.y)) };
  };
  const zoomTo = (nz: number) => { const zz = Math.max(1, Math.min(MAX_ZOOM, nz)); setZ(zz); setT((p) => clamp(p, zz)); };

  // The handlers read refs only inside touch events, never while rendering.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { st.current.start = st.current.t; st.current.d0 = 0; st.current.z0 = st.current.z; },
    onPanResponderMove: (e, g) => {
      const touches = e.nativeEvent.touches;
      if (touches && touches.length >= 2) {
        const d = Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY);
        if (!st.current.d0) { st.current.d0 = d; st.current.z0 = st.current.z; return; }
        const nz = Math.max(1, Math.min(MAX_ZOOM, st.current.z0 * (d / st.current.d0)));
        setZ(nz); setT((p) => clamp(p, nz));
        return;
      }
      setT(clamp({ x: st.current.start.x + g.dx, y: st.current.start.y + g.dy }, st.current.z));
    },
  }));

  const dispW = src.w * base * z, dispH = src.h * base * z;
  // The crop in source pixels: the circle's square, mapped back through the current zoom and offset.
  const side = F / (base * z);
  const crop = {
    originX: Math.max(0, Math.round(src.w / 2 - t.x / (base * z) - side / 2)),
    originY: Math.max(0, Math.round(src.h / 2 - t.y / (base * z) - side / 2)),
    width: Math.round(Math.min(side, src.w)), height: Math.round(Math.min(side, src.h)),
  };

  const save = async () => {
    setWork(true); setPrep(null);
    try {
      const render = async (px: number, q: number) => {
        const img = await ImageManipulator.manipulate(src.uri).crop(crop).resize({ width: px, height: px }).renderAsync();
        const out = await img.saveAsync({ format: SaveFormat.JPEG, compress: q, base64: true });
        if (!out.base64) throw new Error('Couldn’t prepare the picture.');
        return out.base64.replace(/^data:image\/\w+;base64,/, '');
      };
      const full = await render(Math.min(512, crop.width), 0.82);
      const thumb = await render(Math.min(160, crop.width), 0.8);
      setWork(false);
      onSave(full, thumb);
    } catch (e) { setWork(false); setPrep(`Couldn’t prepare the picture (${(e as Error).message}). Try another one.`); }
  };

  const preview = (size: number) => (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', borderWidth: 2, borderColor: colors.borderStrong, backgroundColor: colors.bgRaised }}>
      <Image source={{ uri: src.uri }} contentFit="cover" style={{ position: 'absolute', width: dispW * (size / F), height: dispH * (size / F), left: (size - dispW * (size / F)) / 2 + t.x * (size / F), top: (size - dispH * (size / F)) / 2 + t.y * (size / F) }} />
    </View>
  );
  const saving = work || !!busy;

  return (
    <>
      <Txt v="bodyS" color={colors.textSecondary} center>Drag to reposition. Pinch, or use − and +, to zoom.</Txt>
      <View style={{ alignSelf: 'center', width: F, height: F, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: '#000' }} {...pan.panHandlers}>
        <Image source={{ uri: src.uri }} contentFit="cover" style={{ position: 'absolute', width: dispW, height: dispH, left: (F - dispW) / 2 + t.x, top: (F - dispH) / 2 + t.y }} />
        {/* Dim everything outside the circle. */}
        <View pointerEvents="none" style={{ position: 'absolute', left: -F, top: -F, width: F * 3, height: F * 3, borderRadius: F * 1.5, borderWidth: F, borderColor: 'rgba(0,0,0,0.62)' }} />
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: F, height: F, borderRadius: F / 2, borderWidth: 1.5, borderColor: tint(colors.steel, 0.8) }} />
      </View>
      <Row gap={12} style={{ alignSelf: 'center' }}>
        <ZoomBtn icon="minus" label="Zoom out" onPress={() => zoomTo(z - 0.25)} disabled={z <= 1} />
        <View style={{ width: 140, height: 4, borderRadius: 2, backgroundColor: colors.bgRaised }}>
          <View style={{ width: `${((z - 1) / (MAX_ZOOM - 1)) * 100}%`, height: 4, borderRadius: 2, backgroundColor: colors.steel }} />
        </View>
        <ZoomBtn icon="plus" label="Zoom in" onPress={() => zoomTo(z + 0.25)} disabled={z >= MAX_ZOOM} />
      </Row>

      <SectionHeader title="Preview" />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, padding: 14, borderRadius: radius.xl, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderSubtle }}>
        {preview(72)}
        <View style={{ flex: 1, gap: 8 }}>
          <Row gap={10}>{preview(40)}<View style={{ flex: 1 }}><Txt v="bodyMStrong" numberOfLines={1}>{name}</Txt><Txt v="caption" color={colors.textTertiary}>In posts and chats</Txt></View></Row>
          <Row gap={10}>{preview(28)}<Txt v="caption" color={colors.textTertiary}>In rankings and lists</Txt></Row>
        </View>
      </View>

      {(prep ?? error) && <Txt v="bodyS" color={colors.danger} center>{prep ?? error}</Txt>}
      <Row gap={10}>
        <View style={{ flex: 1 }}><Button label="Cancel" kind="secondary" disabled={saving} onPress={onCancel} /></View>
        <View style={{ flex: 1 }}><Button label={saving ? 'Saving…' : 'Save picture'} disabled={saving} onPress={save} /></View>
      </Row>
    </>
  );
}

function ZoomBtn({ icon, label, onPress, disabled }: { icon: 'minus' | 'plus'; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.borderStrong, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 })}>
      {icon === 'plus' ? <Icon name="plus" size={18} /> : <View style={{ width: 14, height: 2, borderRadius: 1, backgroundColor: colors.textPrimary }} />}
    </Pressable>
  );
}
