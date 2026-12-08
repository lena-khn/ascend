import { useState } from 'react';
import { View } from 'react-native';

import { Icon } from '@/components/icon';
import { Card, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { ItemAction, ItemGrid, itemsOf, KINDS, KindTabs, PointsCard, Showcase, useWardrobe } from '@/components/wardrobe';
import { cosmeticById, type Cosmetic, type CosmeticKind } from '@/data/cosmetics';
import { EARNING_RULES } from '@/lib/points';
import { useAuth } from '@/lib/session';
import { colors } from '@/theme';

/**
 * The Character Shop: items unlocked with ASCEND Points, and Premium items. Every item shows its
 * price or requirement up front, previews on your character before you spend anything, and asks
 * for confirmation with the exact price and balance after. No timers, no limited-time offers.
 */
export default function Shop() {
  const auth = useAuth();
  const me = auth.status === 'signedIn' ? auth.userId ?? null : null;
  const w = useWardrobe(me);
  // Only categories that actually have something to unlock (no empty shelves).
  const kinds = KINDS.filter((k) => itemsOf(k.id, true).length > 0);
  const [kind, setKind] = useState<CosmeticKind>(kinds[0]?.id ?? 'effect');
  const [sel, setSel] = useState<string | null>(null);
  const selected = cosmeticById(sel);
  const items = itemsOf(kind, true).sort((a, b) => Number(a.unlock.by === 'premium') - Number(b.unlock.by === 'premium') || price(a) - price(b));
  const p = w.wallet.points;

  return (
    <Screen>
      <TopBar title="Character Shop" />
      <PointsCard w={w} signedIn={!!me} />
      <Showcase w={w} height={300} />

      <KindTabs value={kind} kinds={kinds} onChange={(k) => { setKind(k); setSel(null); }} />
      {selected && selected.kind === kind ? <ItemAction key={selected.id} w={w} x={selected} signedIn={!!me} />
        : <Txt v="bodyS" color={colors.textTertiary}>Tap an item to preview it on your character.</Txt>}
      <ItemGrid w={w} items={items} selected={sel} onSelect={(x: Cosmetic) => { setSel(x.id); w.setPreview((pv) => ({ ...pv, [x.kind]: x.id })); }} />

      <SectionHeader title="How you earn points" />
      <Card style={{ gap: 12 }}>
        {EARNING_RULES.map((r) => (
          <Row key={r.text} gap={10} style={{ alignItems: 'flex-start' }}><Icon name={r.icon} size={15} color={colors.steel} /><Txt v="bodyS" color={colors.textSecondary} style={{ flex: 1 }}>{r.text}</Txt></Row>
        ))}
        {p && (
          <View style={{ gap: 6, paddingTop: 10, borderTopWidth: 1, borderColor: colors.borderSubtle }}>
            <Row between><Txt v="caption" color={colors.textTertiary}>From XP</Txt><Txt v="caption" color={colors.textSecondary}>{p.xp_points.toLocaleString('en-US')}</Txt></Row>
            <Row between><Txt v="caption" color={colors.textTertiary}>From levels</Txt><Txt v="caption" color={colors.textSecondary}>{p.level_points.toLocaleString('en-US')}</Txt></Row>
            <Row between><Txt v="caption" color={colors.textTertiary}>From challenges</Txt><Txt v="caption" color={colors.textSecondary}>{p.badge_points.toLocaleString('en-US')}</Txt></Row>
            <Row between><Txt v="caption" color={colors.textTertiary}>Spent</Txt><Txt v="caption" color={colors.textSecondary}>−{p.spent.toLocaleString('en-US')}</Txt></Row>
          </View>
        )}
        <Txt v="caption" color={colors.textTertiary}>Points can’t be bought, and spending them never touches your XP. Recovery work in Break Bad Habits stays private and isn’t counted.</Txt>
      </Card>
    </Screen>
  );
}

const price = (x: Cosmetic) => (x.unlock.by === 'points' ? x.unlock.price : 0);
