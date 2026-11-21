// Character cosmetics: frames, backgrounds, effects and titles. All earned by real progress
// (level, rank, path level, bosses, achievements) — none can be bought, and XP is never spent.

export type CosmeticKind = 'frame' | 'background' | 'effect' | 'title';
export type Unlock =
  | { by: 'start' }
  | { by: 'level'; level: number }
  | { by: 'rank'; index: number }
  | { by: 'path'; level: number }
  | { by: 'boss'; id: string }
  | { by: 'achievements'; count: number };
export type Cosmetic = { id: string; kind: CosmeticKind; name: string; unlock: Unlock; value: string };

// Values are theme-safe: frame = border style, background = two gradient stops, effect = glow strength.
export const COSMETICS: Cosmetic[] = [
  { id: 'frame-plain', kind: 'frame', name: 'Steel', unlock: { by: 'start' }, value: '#36363B' },
  { id: 'frame-blue', kind: 'frame', name: 'Falcon Blue', unlock: { by: 'level', level: 3 }, value: '#1E56F0' },
  { id: 'frame-sky', kind: 'frame', name: 'Sky Edge', unlock: { by: 'rank', index: 2 }, value: '#5B8CFF' },
  { id: 'frame-ice', kind: 'frame', name: 'Ice Crown', unlock: { by: 'boss', id: 'focus-7' }, value: '#A9BCEB' },
  { id: 'frame-bar', kind: 'frame', name: 'Bar Guardian', unlock: { by: 'boss', id: 'pull-up' }, value: '#7FA4FF' },
  { id: 'frame-white', kind: 'frame', name: 'Legend White', unlock: { by: 'rank', index: 6 }, value: '#E6ECF7' },

  { id: 'bg-night', kind: 'background', name: 'Night', unlock: { by: 'start' }, value: '#141416,#0A0A0C' },
  { id: 'bg-deep', kind: 'background', name: 'Deep Blue', unlock: { by: 'level', level: 5 }, value: '#0B1A4A,#0A0F22' },
  { id: 'bg-storm', kind: 'background', name: 'Storm', unlock: { by: 'path', level: 3 }, value: '#1A2238,#08090F' },
  { id: 'bg-dawn', kind: 'background', name: 'Dawn Ridge', unlock: { by: 'boss', id: 'morning-21' }, value: '#16295E,#0B0D16' },
  { id: 'bg-summit', kind: 'background', name: 'Summit', unlock: { by: 'rank', index: 4 }, value: '#1E3A8A,#050505' },

  { id: 'fx-none', kind: 'effect', name: 'None', unlock: { by: 'start' }, value: '0' },
  { id: 'fx-glow', kind: 'effect', name: 'Soft Glow', unlock: { by: 'level', level: 8 }, value: '0.5' },
  { id: 'fx-aura', kind: 'effect', name: 'Aura', unlock: { by: 'achievements', count: 8 }, value: '0.8' },
  { id: 'fx-blaze', kind: 'effect', name: 'Blue Blaze', unlock: { by: 'boss', id: 'discipline-30' }, value: '1' },

  { id: 't-initiate', kind: 'title', name: 'The Initiate', unlock: { by: 'start' }, value: '' },
  { id: 't-riser', kind: 'title', name: 'The Riser', unlock: { by: 'level', level: 4 }, value: '' },
  { id: 't-unbroken', kind: 'title', name: 'The Unbroken', unlock: { by: 'boss', id: 'discipline-30' }, value: '' },
  { id: 't-scholar', kind: 'title', name: 'The Scholar', unlock: { by: 'boss', id: 'first-book' }, value: '' },
  { id: 't-iron', kind: 'title', name: 'Iron Body', unlock: { by: 'boss', id: 'fitness-30' }, value: '' },
  { id: 't-falcon', kind: 'title', name: 'The Falcon', unlock: { by: 'rank', index: 3 }, value: '' },
];

export type UnlockCtx = { level: number; rankIndex: number; topPathLevel: number; bosses: string[]; achievements: number };

export function isUnlocked(c: Cosmetic, x: UnlockCtx): boolean {
  const u = c.unlock;
  switch (u.by) {
    case 'start': return true;
    case 'level': return x.level >= u.level;
    case 'rank': return x.rankIndex >= u.index;
    case 'path': return x.topPathLevel >= u.level;
    case 'boss': return x.bosses.includes(u.id);
    case 'achievements': return x.achievements >= u.count;
  }
}

export function unlockText(c: Cosmetic, rankName: (i: number) => string, bossName: (id: string) => string): string {
  const u = c.unlock;
  switch (u.by) {
    case 'start': return 'Starter';
    case 'level': return `Reach level ${u.level}`;
    case 'rank': return `Reach ${rankName(u.index)}`;
    case 'path': return `Any skill path to level ${u.level}`;
    case 'boss': return `Defeat ${bossName(u.id)}`;
    case 'achievements': return `${u.count} achievements`;
  }
}

/** Cosmetics a level-up unlocks (shown on the level-up screen). */
export const unlockedAtLevel = (level: number) => COSMETICS.filter((c) => c.unlock.by === 'level' && c.unlock.level === level);
