// The character wardrobe, shared by the Character showcase (your whole collection) and the Character
// Shop (point and Premium items). Tap an item to preview it on your character; nothing changes until
// you press Equip, and nothing is bought until you confirm the exact price.
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Crest, useCharacter } from '@/components/character';
import { Sheet } from '@/components/sheet';
import { Icon, type IconName } from '@/components/icon';
import { PlayerPortrait } from '@/components/player-portrait';
import { ProgressBar } from '@/components/rpg';
import { CHARACTER_AVATAR } from '@/components/social';
import { Button, Eyebrow, Row, success, tap, Txt } from '@/components/ui';
import { bossById } from '@/data/bosses';
import { activeDays, auraOf, cosmeticById, COSMETICS, isUnlocked, unlockProgress, unlockText, type Cosmetic, type CosmeticKind, type UnlockCtx } from '@/data/cosmetics';
import { buy, useWallet } from '@/lib/points';
import { RANKS } from '@/lib/xp';
import { colors, radius, tint } from '@/theme';

export const KINDS: { id: CosmeticKind; label: string; icon: IconName }[] = [
  { id: 'character', label: 'Characters', icon: 'user' },
  { id: 'effect', label: 'Auras', icon: 'sparkles' },
  { id: 'background', label: 'Backdrops', icon: 'image' },
  { id: 'frame', label: 'Frames', icon: 'shield' },
  { id: 'title', label: 'Titles', icon: 'crown' },
  { id: 'animation', label: 'Animations', icon: 'play' },
];
const KIND_ONE: Record<CosmeticKind, string> = { character: 'Character', effect: 'Aura', background: 'Backdrop', frame: 'Frame', title: 'Title', animation: 'Animation' };

/** Points glyph, used wherever a price or balance is shown. */
export function PointsTag({ n, size = 'bodyMStrong', color = colors.textPrimary }: { n: number; size?: 'bodyMStrong' | 'hudS' | 'caption' | 'headingS'; color?: string }) {
  return <Row gap={4}><Icon name="sparkles" size={size === 'caption' ? 11 : 14} color={colors.steel} /><Txt v={size} color={color} style={{ fontVariant: ['tabular-nums'] }}>{n.toLocaleString('en-US')}</Txt></Row>;
}

/** Everything the wardrobe needs: your progress, wallet, what's equipped and what's being previewed. */
export function useWardrobe(me: string | null) {
  const c = useCharacter();
  const s = c.s;
  const wallet = useWallet(me);
  const premium = c.premium || !!wallet.points?.premium;
  const ctx: UnlockCtx = {
    level: c.lv.level, rankIndex: c.rk.index, topPathLevel: Math.max(1, ...c.paths.filter((p) => p.xp > 0).map((p) => p.level)),
    bosses: Object.entries(s.bosses).filter(([, r]) => r.wonAt).map(([id]) => id), achievements: Object.keys(s.achievements).length,
    activeDays: activeDays(s.xp), owned: wallet.owned, premium,
  };
  const equipped = (k: CosmeticKind) => (k === 'character' ? s.character.character ?? 'char-kael' : k === 'animation' ? s.character.animation ?? 'anim-breath' : s.character[k]);
  const [preview, setPreview] = useState<Partial<Record<CosmeticKind, string>>>({});
  const shown = (k: CosmeticKind) => preview[k] ?? equipped(k);
  const equip = (x: Cosmetic) => { s.setCharacter({ [x.kind]: x.id }); setPreview((p) => { const n = { ...p }; delete n[x.kind]; return n; }); success(); };
  return { c, wallet, ctx, premium, equipped, preview, setPreview, shown, equip, balance: wallet.points?.balance ?? 0 };
}
export type Wardrobe = ReturnType<typeof useWardrobe>;

/** The large showcase: your character with the previewed (or equipped) backdrop, aura, frame, title and motion. */
export function Showcase({ w, height }: { w: Wardrobe; height?: number }) {
  const { width } = useWindowDimensions();
  const h = height ?? Math.round(Math.min(width * 1.1, 480));
  const c = w.c;
  const bg = (cosmeticById(w.shown('background'))?.value ?? '#090A0D,#000000').split(',') as [string, string];
  const aura = auraOf(w.shown('effect'));
  const frame = cosmeticById(w.shown('frame'))?.value ?? colors.borderStrong;
  const title = cosmeticById(w.shown('title'))?.name ?? 'The Initiate';
  const motion = (cosmeticById(w.shown('animation'))?.value ?? 'breath') as 'breath' | 'pulse' | 'sweep';
  const previewing = Object.keys(w.preview).length > 0;
  // The art is 2:3; keep it at least as wide as the panel so its edges never show inside the frame.
  const panelW = Math.min(width, 720) - 40;
  const artH = Math.max(h * 1.12, panelW * 1.5 * 1.04);
  return (
    <View style={{ height: h, borderRadius: radius.xxl, overflow: 'hidden', borderWidth: 1.5, borderColor: frame }}>
      <LinearGradient colors={bg} style={StyleSheet.absoluteFill} />
      <View style={{ position: 'absolute', top: -h * 0.02, alignSelf: 'center' }}>
        <PlayerPortrait height={artH} aura={aura.strength} auraColor={aura.color} motion={motion} base={bg[1]} fadeSides pulseOn={c.total} />
      </View>
      <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.75)', '#000000']} locations={[0, 0.5, 1]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: h * 0.42 }} />
      {previewing && (
        <Pressable accessibilityRole="button" accessibilityLabel="Previewing. Tap to go back to what you have equipped" onPress={() => { tap(); w.setPreview({}); }}
          style={{ position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 30, borderRadius: radius.pill, backgroundColor: 'rgba(0,0,0,0.6)', borderWidth: 1, borderColor: colors.glassBorder }}>
          <Icon name="eye" size={13} color={colors.steel} /><Txt v="caption" color={colors.textSecondary}>Preview · Reset</Txt>
        </Pressable>
      )}
      <View style={{ position: 'absolute', left: 18, right: 18, bottom: 18, gap: 8 }}>
        <Eyebrow text={title} />
        <Txt v="displayL" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{c.name}</Txt>
        <Row gap={8}>
          <Crest stage={c.rk.index} size={26} frame={frame} />
          <Txt v="bodyMStrong" color={colors.textSecondary}>{c.rk.rank.name}</Txt>
          <View style={{ flex: 1 }} />
          <Txt v="hudS" color={colors.steel} style={{ letterSpacing: 1.4 }}>LV</Txt>
          <Txt v="hudM">{c.lv.level}</Txt>
        </Row>
        <ProgressBar progress={c.lv.progress} height={6} />
      </View>
    </View>
  );
}

/** Horizontal category selector (six categories don't fit a segmented control on a phone). */
export function KindTabs({ value, onChange, kinds = KINDS }: { value: CosmeticKind; onChange: (k: CosmeticKind) => void; kinds?: typeof KINDS }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8 }} style={{ marginHorizontal: -2, flexGrow: 0 }}>
      {kinds.map((k) => {
        const on = k.id === value;
        return (
          <Pressable key={k.id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => { tap(); onChange(k.id); }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: on ? colors.accent : colors.glassCard, borderWidth: 1, borderColor: on ? colors.accent : colors.glassBorder }}>
            <Icon name={k.icon} size={14} color={on ? colors.textOnAccent : colors.textSecondary} />
            <Txt v="bodyS" color={on ? colors.textOnAccent : colors.textSecondary}>{k.label}</Txt>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** A small, honest preview of one item. */
export function Swatch({ x, size = 56, dim }: { x: Cosmetic; size?: number; dim?: boolean }) {
  const o = dim ? 0.55 : 1;
  const disc = { width: size, height: size, borderRadius: size / 2, overflow: 'hidden' as const, opacity: o };
  switch (x.kind) {
    case 'character':
      return <View style={[disc, { borderWidth: 2, borderColor: colors.borderStrong }]}><Image source={CHARACTER_AVATAR} style={{ width: '100%', height: '100%' }} contentFit="cover" /></View>;
    case 'frame':
      return <View style={[disc, { borderWidth: 3, borderColor: x.value }]}><Image source={CHARACTER_AVATAR} style={{ width: '100%', height: '100%' }} contentFit="cover" /></View>;
    case 'background': {
      const [a, b] = x.value.split(',') as [string, string];
      return <LinearGradient colors={[a, b]} style={{ width: size, height: size, borderRadius: 14, borderWidth: 1, borderColor: colors.borderStrong, opacity: o }} />;
    }
    case 'effect': {
      const aura = auraOf(x.id);
      return (
        <View style={[disc, { backgroundColor: '#05070A', borderWidth: 1, borderColor: colors.borderStrong }]}>
          {aura.strength > 0 && (
            <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
              <Defs><RadialGradient id={`sw-${x.id}`} cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor={aura.color} stopOpacity={0.25 + aura.strength * 0.5} /><Stop offset="1" stopColor={aura.color} stopOpacity={0} /></RadialGradient></Defs>
              <Rect width={size} height={size} fill={`url(#sw-${x.id})`} />
            </Svg>
          )}
          <View style={{ position: 'absolute', left: size * 0.2, top: size * 0.2, width: size * 0.6, height: size * 0.6, borderRadius: size * 0.3, overflow: 'hidden' }}>
            <Image source={CHARACTER_AVATAR} style={{ width: '100%', height: '100%' }} contentFit="cover" />
          </View>
        </View>
      );
    }
    case 'title':
      return <View style={[disc, { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgElevated }]}><Icon name="crown" size={size * 0.38} color={colors.steel} /></View>;
    case 'animation':
      return <View style={[disc, { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgElevated }]}><Icon name={x.value === 'breath' ? 'moon' : x.value === 'pulse' ? 'sparkles' : 'sun'} size={size * 0.38} color={colors.steel} /></View>;
  }
}

/** Grid of items in one category. Tapping selects (and previews) an item. */
export function ItemGrid({ w, items, selected, onSelect }: { w: Wardrobe; items: Cosmetic[]; selected: string | null; onSelect: (x: Cosmetic) => void }) {
  const { width } = useWindowDimensions();
  const cols = width >= 600 ? 4 : 3;
  const tileW = (Math.min(width, 720) - 40 - (cols - 1) * 10) / cols;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {items.map((x) => {
        const got = isUnlocked(x, w.ctx);
        const on = w.equipped(x.kind) === x.id;
        const sel = selected === x.id;
        const status = on ? 'Equipped' : got ? (x.unlock.by === 'points' ? 'Owned' : x.unlock.by === 'premium' ? 'Premium' : 'Unlocked') : null;
        return (
          <Pressable key={x.id} accessibilityRole="button" accessibilityState={{ selected: sel }}
            accessibilityLabel={`${x.name}, ${KIND_ONE[x.kind]}. ${status ?? `Locked: ${unlockText(x, (i) => RANKS[i].name, (id) => bossById(id)?.name ?? id)}`}`}
            onPress={() => { tap(); onSelect(x); }}
            style={({ pressed }) => ({ width: tileW, alignItems: 'center', gap: 6, paddingVertical: 12, paddingHorizontal: 6, borderRadius: radius.lg, backgroundColor: sel ? colors.accentSoft : colors.glassCard, borderWidth: 1, borderColor: sel ? tint(colors.steel, 0.7) : colors.glassBorder, opacity: pressed ? 0.85 : 1 })}>
            <View>
              <Swatch x={x} dim={!got} />
              {!got && <View style={{ position: 'absolute', right: -4, bottom: -2, width: 20, height: 20, borderRadius: 10, backgroundColor: colors.bgRaised, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderStrong }}><Icon name={x.unlock.by === 'premium' ? 'crown' : 'lock'} size={10} color={x.unlock.by === 'premium' ? colors.gold : colors.textSecondary} /></View>}
              {on && <View style={{ position: 'absolute', right: -4, bottom: -2, width: 20, height: 20, borderRadius: 10, backgroundColor: colors.steel, alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={11} color={colors.textOnAccent} strokeWidth={3} /></View>}
            </View>
            <Txt v="bodyS" numberOfLines={1} color={got ? colors.textPrimary : colors.textSecondary} style={{ fontSize: 13 }}>{x.name}</Txt>
            {status ? <Txt v="caption" color={on ? colors.steel : colors.textTertiary} numberOfLines={1}>{status}</Txt>
              : x.unlock.by === 'points' ? <PointsTag n={x.unlock.price} size="caption" color={colors.textSecondary} />
                : x.unlock.by === 'premium' ? <Txt v="caption" color={colors.gold}>Premium</Txt>
                  : <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{unlockText(x, (i) => RANKS[i].name, (id) => bossById(id)?.name ?? id)}</Txt>}
          </Pressable>
        );
      })}
    </View>
  );
}

/** What you can do with the selected item: equip it, unlock it with points (after confirming), or see how it's earned. */
export function ItemAction({ w, x, signedIn }: { w: Wardrobe; x: Cosmetic; signedIn: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const got = isUnlocked(x, w.ctx);
  const on = w.equipped(x.kind) === x.id;
  const how = unlockText(x, (i) => RANKS[i].name, (id) => bossById(id)?.name ?? id);
  const price = x.unlock.by === 'points' ? x.unlock.price : 0;
  const short = Math.max(0, price - w.balance);

  const doBuy = async () => {
    setBusy(true); setMsg(null);
    try {
      const left = await buy(x.id);
      w.wallet.setOwned((o) => [...o, x.id]);
      w.wallet.setPoints((p) => (p ? { ...p, balance: left, spent: p.spent + price } : p));
      w.equip(x);
      setMsg({ ok: true, text: `${x.name} unlocked and equipped. It’s yours to keep.` });
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); w.wallet.reload(); }
    setBusy(false); setConfirm(false);
  };

  return (
    <View style={{ gap: 10, padding: 14, borderRadius: radius.xl, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderSubtle }}>
      <Row gap={12}>
        <Swatch x={x} size={48} dim={!got} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Txt v="caption" color={colors.textTertiary}>{KIND_ONE[x.kind].toUpperCase()} · {x.unlock.by === 'points' ? 'ASCEND POINTS' : x.unlock.by === 'premium' ? 'PREMIUM' : x.unlock.by === 'start' ? 'STARTER' : x.unlock.by === 'days' ? 'FIND · ACTIVE DAYS' : 'EARNED BY PROGRESS'}</Txt>
          <Txt v="headingS" numberOfLines={1}>{x.name}</Txt>
          {!!x.blurb && <Txt v="bodyS" color={colors.textSecondary} numberOfLines={2}>{x.blurb}</Txt>}
        </View>
      </Row>
      {on ? <Button label="Equipped" icon="check" kind="secondary" disabled onPress={() => {}} />
        : got ? <Button label={`Equip ${KIND_ONE[x.kind].toLowerCase()}`} onPress={() => w.equip(x)} />
          : x.unlock.by === 'points' ? (
            !signedIn ? <Button label="Sign in to use points" kind="secondary" onPress={() => router.push('/log-in?next=/shop' as never)} />
              : w.wallet.state === 'loading' ? <ActivityIndicator color={colors.textTertiary} />
                : short > 0 ? (
                  <View style={{ gap: 6 }}>
                    <Button label={`Unlock for ${price.toLocaleString('en-US')} points`} disabled onPress={() => {}} />
                    <ProgressBar progress={unlockProgress(x, w.ctx, w.balance)} height={4} />
                    <Txt v="caption" color={colors.textTertiary}>{short.toLocaleString('en-US')} more points needed. You have {w.balance.toLocaleString('en-US')}.</Txt>
                  </View>
                ) : <Button label={`Unlock for ${price.toLocaleString('en-US')} points`} onPress={() => { tap(); setConfirm(true); }} />
          ) : x.unlock.by === 'premium' ? (
            <View style={{ gap: 6 }}>
              <Button label="Included with Premium" icon="crown" kind="secondary" onPress={() => router.push({ pathname: '/premium', params: { feature: 'cosmetics', source: 'wardrobe' } } as never)} />
              <Txt v="caption" color={colors.textTertiary}>Included with Premium while you’re subscribed. Cosmetic only — it never affects XP or rankings.</Txt>
            </View>
          ) : (
            <View style={{ gap: 6 }}>
              <Row gap={6}><Icon name="lock" size={13} color={colors.textTertiary} /><Txt v="bodyS" color={colors.textSecondary}>{how}</Txt></Row>
              {x.unlock.by !== 'boss' && <ProgressBar progress={unlockProgress(x, w.ctx)} height={4} />}
              {x.unlock.by === 'days' && <Txt v="caption" color={colors.textTertiary}>{`${w.ctx.activeDays ?? 0} of ${x.unlock.count} active days. Any day you earn XP counts — they don’t need to be in a row, and a missed day never costs one.`}</Txt>}
            </View>
          )}
      {msg && <Txt v="bodyS" color={msg.ok ? colors.success : colors.danger}>{msg.text}</Txt>}

      <Sheet visible={confirm} onClose={() => setConfirm(false)} locked={busy} title={`Unlock ${x.name}?`} subtitle={`${KIND_ONE[x.kind]} · yours to keep`}
        footer={<Button label={busy ? 'Unlocking…' : `Unlock for ${price.toLocaleString('en-US')} points`} disabled={busy} onPress={doBuy} />}>
        <Row gap={14} style={{ padding: 14, borderRadius: radius.xl, backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.borderSubtle }}>
          <Swatch x={x} size={56} />
          <View style={{ flex: 1, gap: 8 }}>
            <Row between><Txt v="bodyS" color={colors.textSecondary}>Price</Txt><PointsTag n={price} /></Row>
            <Row between><Txt v="bodyS" color={colors.textSecondary}>Your balance</Txt><PointsTag n={w.balance} /></Row>
            <View style={{ height: 1, backgroundColor: colors.borderSubtle }} />
            <Row between><Txt v="bodyS" color={colors.textSecondary}>After unlocking</Txt><PointsTag n={w.balance - price} /></Row>
          </View>
        </Row>
        <Txt v="caption" color={colors.textTertiary}>Points are earned by real progress and can’t be bought with money.</Txt>
      </Sheet>
    </View>
  );
}

/** Your point balance with a link to how points are earned. */
export function PointsCard({ w, signedIn, onShop }: { w: Wardrobe; signedIn: boolean; onShop?: () => void }) {
  const p = w.wallet.points;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={signedIn ? `${p?.balance ?? 0} ASCEND Points. Open the shop` : 'Sign in to earn ASCEND Points'} disabled={!onShop && signedIn}
      onPress={() => { tap(); if (!signedIn) router.push('/log-in?next=/shop' as never); else onShop?.(); }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.xl, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderSubtle, opacity: pressed ? 0.9 : 1 })}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}><Icon name="sparkles" size={18} color={colors.steel} /></View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Txt v="caption" color={colors.textTertiary}>ASCEND POINTS</Txt>
        {!signedIn ? <Txt v="bodyMStrong">Sign in to earn and spend points</Txt>
          : w.wallet.state === 'loading' ? <ActivityIndicator color={colors.textTertiary} style={{ alignSelf: 'flex-start' }} />
            : typeof w.wallet.state === 'object' ? <Txt v="bodyS" color={colors.textSecondary}>{w.wallet.state.error}</Txt>
              : <PointsTag n={p?.balance ?? 0} size="headingS" />}
      </View>
      {onShop && <Row gap={4}><Txt v="bodyS" color={colors.textSecondary}>Shop</Txt><Icon name="chevR" size={14} color={colors.textTertiary} /></Row>}
    </Pressable>
  );
}

export const itemsOf = (kind: CosmeticKind, shopOnly = false) => COSMETICS.filter((x) => x.kind === kind && (!shopOnly || x.unlock.by === 'points' || x.unlock.by === 'premium'));
