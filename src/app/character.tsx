import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Icon } from '@/components/icon';
import { ProgressBar } from '@/components/rpg';
import { Card, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { ItemAction, ItemGrid, itemsOf, KindTabs, PointsCard, Showcase, useWardrobe } from '@/components/wardrobe';
import { ACHIEVEMENTS } from '@/data/content';
import { cosmeticById, COSMETICS, isUnlocked, type Cosmetic, type CosmeticKind } from '@/data/cosmetics';
import { useAuth } from '@/lib/session';
import { colors } from '@/theme';

/**
 * Your character: the showcase (with whatever you're previewing), your collection by category,
 * equip in one tap, and how each locked item is earned. Points and Premium items open the shop flow
 * right here; nothing changes until you press Equip, and nothing is bought without a confirmation.
 */
export default function Character() {
  const auth = useAuth();
  const me = auth.status === 'signedIn' ? auth.userId ?? null : null;
  const w = useWardrobe(me);
  const c = w.c;
  const s = c.s;
  const [kind, setKind] = useState<CosmeticKind>('effect');
  const [sel, setSel] = useState<string | null>(null);
  const selected = cosmeticById(sel);
  const items = itemsOf(kind);
  const owned = COSMETICS.filter((x) => isUnlocked(x, w.ctx)).length;
  const missionsDone = Object.values(s.completions).reduce((a, l) => a + l.length, 0);
  const goalsDone = s.goals.filter((g) => g.completedAt).length;

  const select = (x: Cosmetic) => {
    setSel(x.id);
    w.setPreview((p) => ({ ...p, [x.kind]: x.id }));
  };

  return (
    <Screen>
      <TopBar title="Character" />
      <Showcase w={w} />

      <View style={{ flexDirection: 'row', borderRadius: 14, borderWidth: 1, borderColor: colors.borderSubtle, backgroundColor: colors.bgSurface }}>
        {[[`${c.total.toLocaleString('en-US')}`, 'Total XP'], [String(w.ctx.achievements), 'Achievements'], [String(w.ctx.bosses.length), 'Bosses'], [`${owned}/${COSMETICS.length}`, 'Collected']].map(([v, l], i) => (
          <View key={l} style={{ flex: 1, alignItems: 'center', paddingVertical: 12, borderLeftWidth: i ? 1 : 0, borderColor: colors.borderSubtle }}>
            <Txt v="hudM" numberOfLines={1} adjustsFontSizeToFit>{v}</Txt><Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{l}</Txt>
          </View>
        ))}
      </View>

      <PointsCard w={w} signedIn={!!me} onShop={() => router.push('/shop' as never)} />

      <SectionHeader title="Customise" />
      <KindTabs value={kind} onChange={(k) => { setKind(k); setSel(null); }} />
      {selected && selected.kind === kind && <ItemAction key={selected.id} w={w} x={selected} signedIn={!!me} />}
      <ItemGrid w={w} items={items} selected={sel} onSelect={select} />
      {kind === 'character' && (
        <Txt v="caption" color={colors.textTertiary}>Kael is the first ASCEND character. More characters arrive as their artwork is finished — each one is free to preview before you unlock it.</Txt>
      )}
      <Txt v="caption" color={colors.textTertiary}>Starter and progress items are free. Finds come from active days — any day you earn XP, in a row or not. Point items are earned with ASCEND Points and are yours to keep. Premium items are included while you’re subscribed. None of it changes XP or rankings.</Txt>

      <SectionHeader title="Attributes" action="Skills" onAction={() => router.push('/tree' as never)} />
      <Card style={{ gap: 10 }}>
        {c.paths.slice(0, 6).map((p) => (
          <View key={p.id} style={{ gap: 4 }}>
            <Row between><Row gap={8}><Icon name={p.icon} size={14} color={colors.steel} /><Txt v="bodyMStrong">{p.name}</Txt></Row><Txt v="hudS" color={colors.textSecondary}>LV {p.level}</Txt></Row>
            <ProgressBar progress={p.xp > 0 ? p.progress : 0} height={5} />
          </View>
        ))}
      </Card>

      <SectionHeader title="Records" action="Achievements" onAction={() => router.push('/achievements')} />
      <Card style={{ gap: 10 }}>
        <Row between><Txt v="bodyM" color={colors.textSecondary}>Check-ins</Txt><Txt v="hudS">{missionsDone}</Txt></Row>
        <Row between><Txt v="bodyM" color={colors.textSecondary}>Goals completed</Txt><Txt v="hudS">{goalsDone}</Txt></Row>
        {ACHIEVEMENTS.filter((a) => s.achievements[a.id]).slice(0, 4).map((a) => <Row key={a.id} gap={10}><Icon name="star" size={16} color={colors.accentLight} /><Txt v="bodyM" style={{ flex: 1 }}>{a.name}</Txt></Row>)}
        {w.ctx.achievements === 0 && <Txt v="bodyS" color={colors.textTertiary}>Complete your first mission to earn an achievement.</Txt>}
      </Card>
    </Screen>
  );
}
