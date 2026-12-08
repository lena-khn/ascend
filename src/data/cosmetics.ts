// Character cosmetics: characters, auras, backdrops, frames, titles and animations.
//
// Three ways to unlock (shown on every item, never hidden or misleading):
//   * starter / progress — free; progress items are earned by level, rank, path level, bosses, achievements,
//                          or active days ("finds": revealed as a surprise, but the rule is always listed).
//   * points             — bought once with ASCEND Points, which are earned only by real progress
//                          (server: supabase/migrations/20261211000000_identity_points.sql). Yours forever.
//   * premium            — part of Premium: usable while subscribed, never sold for points.
// XP is never spent, and nothing here changes XP, rankings or any competitive result.
// Ids, kinds and prices must match public.shop_items (tests/db/points.test.mjs checks it).

export type CosmeticKind = 'character' | 'effect' | 'background' | 'frame' | 'title' | 'animation';
export type Unlock =
  | { by: 'start' }
  | { by: 'level'; level: number }
  | { by: 'rank'; index: number }
  | { by: 'path'; level: number }
  | { by: 'boss'; id: string }
  | { by: 'achievements'; count: number }
  /** Active days: any day with real XP earned. Not in a row: a missed day never costs one. */
  | { by: 'days'; count: number }
  | { by: 'points'; price: number }
  | { by: 'premium' };
/**
 * `value` is theme-safe data: frame = ring colour; background = two gradient stops; effect = "strength,colour"
 * (strength 0–1, colour optional, defaults to the steel accent); animation = motion id; character = art id.
 */
export type Cosmetic = { id: string; kind: CosmeticKind; name: string; unlock: Unlock; value: string; blurb?: string };

export const COSMETICS: Cosmetic[] = [
  // Characters. Kael is the one approved character so far; new ones are added here only once their art is approved.
  { id: 'char-kael', kind: 'character', name: 'Kael', unlock: { by: 'start' }, value: 'kael', blurb: 'A calm swordsman who climbs one disciplined day at a time.' },

  { id: 'fx-none', kind: 'effect', name: 'None', unlock: { by: 'start' }, value: '0', blurb: 'No light behind your character.' },
  { id: 'fx-glow', kind: 'effect', name: 'Soft Glow', unlock: { by: 'level', level: 8 }, value: '0.5', blurb: 'A quiet steel light.' },
  { id: 'fx-aura', kind: 'effect', name: 'Aura', unlock: { by: 'achievements', count: 8 }, value: '0.8', blurb: 'A stronger steel aura.' },
  { id: 'fx-blaze', kind: 'effect', name: 'White Blaze', unlock: { by: 'boss', id: 'discipline-30' }, value: '1,#F2F5FA', blurb: 'Earned by finishing 30 days of discipline.' },
  { id: 'fx-frost', kind: 'effect', name: 'Frost', unlock: { by: 'points', price: 250 }, value: '0.7,#A9D4F5', blurb: 'Pale winter light.' },
  { id: 'fx-ember', kind: 'effect', name: 'Ember', unlock: { by: 'points', price: 350 }, value: '0.65,#E08A5E', blurb: 'The warmth of a banked fire.' },
  { id: 'fx-verdant', kind: 'effect', name: 'Verdant', unlock: { by: 'points', price: 450 }, value: '0.65,#78C9A0', blurb: 'Green light, like growth.' },
  { id: 'fx-dusk', kind: 'effect', name: 'Dusk', unlock: { by: 'points', price: 600 }, value: '0.7,#A08BE0', blurb: 'Violet light at the end of the day.' },
  { id: 'fx-starlight', kind: 'effect', name: 'Starlight', unlock: { by: 'days', count: 21 }, value: '0.6,#BFD3F2', blurb: 'Found on your 21st active day.' },
  { id: 'fx-moonlit', kind: 'effect', name: 'Moonlit', unlock: { by: 'premium' }, value: '0.85,#DCE6F8', blurb: 'Bright, cold moonlight.' },
  { id: 'fx-eclipse', kind: 'effect', name: 'Eclipse Gold', unlock: { by: 'premium' }, value: '0.8,#D9B86C', blurb: 'A gold corona.' },

  // Backdrops stay in the key art's own dark, cold light, so the character always sits in the scene.
  { id: 'bg-night', kind: 'background', name: 'Night', unlock: { by: 'start' }, value: '#090A0D,#000000' },
  { id: 'bg-deep', kind: 'background', name: 'Mist', unlock: { by: 'level', level: 5 }, value: '#111722,#000000' },
  { id: 'bg-storm', kind: 'background', name: 'Stone', unlock: { by: 'path', level: 3 }, value: '#15171B,#030304' },
  { id: 'bg-dawn', kind: 'background', name: 'Dawn Ridge', unlock: { by: 'boss', id: 'morning-21' }, value: '#1A150E,#030201' },
  { id: 'bg-summit', kind: 'background', name: 'Summit', unlock: { by: 'rank', index: 4 }, value: '#0F1B30,#000000' },
  { id: 'bg-harbor', kind: 'background', name: 'Harbor Night', unlock: { by: 'points', price: 200 }, value: '#0B1622,#010203' },
  { id: 'bg-ember', kind: 'background', name: 'Ashen Ember', unlock: { by: 'points', price: 400 }, value: '#1E100B,#020101' },
  { id: 'bg-pine', kind: 'background', name: 'Pine Hollow', unlock: { by: 'points', price: 400 }, value: '#0C1813,#010302' },
  { id: 'bg-tide', kind: 'background', name: 'Low Tide', unlock: { by: 'days', count: 50 }, value: '#0D1A24,#000000' },
  { id: 'bg-royal', kind: 'background', name: 'Royal Night', unlock: { by: 'premium' }, value: '#15112B,#020106' },

  // Frames: the ring around your picture in Community, and around your character card.
  { id: 'frame-plain', kind: 'frame', name: 'Steel', unlock: { by: 'start' }, value: '#3A3A3A' },
  { id: 'frame-blue', kind: 'frame', name: 'White', unlock: { by: 'level', level: 3 }, value: '#FFFFFF' },
  { id: 'frame-sky', kind: 'frame', name: 'Silver Edge', unlock: { by: 'rank', index: 2 }, value: '#9EA4AD' },
  { id: 'frame-ice', kind: 'frame', name: 'Champagne', unlock: { by: 'boss', id: 'focus-7' }, value: '#C8AE7A' },
  { id: 'frame-bar', kind: 'frame', name: 'Bar Guardian', unlock: { by: 'boss', id: 'pull-up' }, value: '#6B7079' },
  { id: 'frame-white', kind: 'frame', name: 'Legend Gold', unlock: { by: 'rank', index: 6 }, value: '#D6B56A' },
  { id: 'frame-cobalt', kind: 'frame', name: 'Cobalt', unlock: { by: 'points', price: 150 }, value: '#4F7BD9' },
  { id: 'frame-jade', kind: 'frame', name: 'Jade', unlock: { by: 'points', price: 300 }, value: '#5FB79A' },
  { id: 'frame-rose', kind: 'frame', name: 'Rose Steel', unlock: { by: 'points', price: 300 }, value: '#C98A9B' },
  { id: 'frame-waystone', kind: 'frame', name: 'Waystone', unlock: { by: 'days', count: 7 }, value: '#7F95B8' },
  { id: 'frame-moonstone', kind: 'frame', name: 'Moonstone', unlock: { by: 'premium' }, value: '#C9D6F2' },

  { id: 't-initiate', kind: 'title', name: 'The Initiate', unlock: { by: 'start' }, value: '' },
  { id: 't-riser', kind: 'title', name: 'The Riser', unlock: { by: 'level', level: 4 }, value: '' },
  { id: 't-unbroken', kind: 'title', name: 'The Unbroken', unlock: { by: 'boss', id: 'discipline-30' }, value: '' },
  { id: 't-scholar', kind: 'title', name: 'The Scholar', unlock: { by: 'boss', id: 'first-book' }, value: '' },
  { id: 't-iron', kind: 'title', name: 'Iron Body', unlock: { by: 'boss', id: 'fitness-30' }, value: '' },
  { id: 't-falcon', kind: 'title', name: 'The Falcon', unlock: { by: 'rank', index: 3 }, value: '' },
  { id: 't-wayfinder', kind: 'title', name: 'The Wayfinder', unlock: { by: 'points', price: 150 }, value: '' },
  { id: 't-steadfast', kind: 'title', name: 'The Steadfast', unlock: { by: 'points', price: 300 }, value: '' },
  { id: 't-ascendant', kind: 'title', name: 'The Ascendant', unlock: { by: 'points', price: 800 }, value: '' },
  { id: 't-hundred', kind: 'title', name: 'Hundred Days', unlock: { by: 'days', count: 100 }, value: '' },
  { id: 't-sovereign', kind: 'title', name: 'Sovereign', unlock: { by: 'premium' }, value: '' },

  // Animations: how your character moves on Home and in the showcase. Reduce Motion always wins.
  { id: 'anim-breath', kind: 'animation', name: 'Calm Breath', unlock: { by: 'start' }, value: 'breath', blurb: 'Slow, steady breathing.' },
  { id: 'anim-pulse', kind: 'animation', name: 'Aura Pulse', unlock: { by: 'points', price: 500 }, value: 'pulse', blurb: 'Your aura swells gently every few seconds.' },
  { id: 'anim-sweep', kind: 'animation', name: 'Light Sweep', unlock: { by: 'premium' }, value: 'sweep', blurb: 'A slow band of light passes over your character.' },
];

export const cosmeticById = (id?: string | null) => (id ? COSMETICS.find((c) => c.id === id) : undefined);

/** Parse an aura value: "0.7,#A9D4F5" → strength and colour. */
export function auraOf(id?: string | null, fallback = '#8FB0E8') {
  const [s, c] = (cosmeticById(id)?.value ?? '0').split(',');
  return { strength: Math.max(0, Math.min(1, Number(s) || 0)), color: c || fallback };
}

export type UnlockCtx = {
  level: number; rankIndex: number; topPathLevel: number; bosses: string[]; achievements: number;
  /** Days with real XP earned (see activeDays). */ activeDays?: number;
  /** Items bought with points (from the server). */ owned?: string[];
  /** Premium is active right now. */ premium?: boolean;
};

export function isUnlocked(c: Cosmetic, x: UnlockCtx): boolean {
  const u = c.unlock;
  switch (u.by) {
    case 'start': return true;
    case 'level': return x.level >= u.level;
    case 'rank': return x.rankIndex >= u.index;
    case 'path': return x.topPathLevel >= u.level;
    case 'boss': return x.bosses.includes(u.id);
    case 'achievements': return x.achievements >= u.count;
    case 'days': return (x.activeDays ?? 0) >= u.count;
    case 'points': return !!x.owned?.includes(c.id);
    case 'premium': return !!x.premium;
  }
}

/** How close you are to unlocking `c`, 0–1, from real progress (bosses are won or not). */
export function unlockProgress(c: Cosmetic, x: UnlockCtx, balance = 0): number {
  const u = c.unlock;
  switch (u.by) {
    case 'start': return 1;
    case 'level': return Math.min(1, x.level / u.level);
    case 'rank': return Math.min(1, x.rankIndex / u.index);
    case 'path': return Math.min(1, x.topPathLevel / u.level);
    case 'boss': return x.bosses.includes(u.id) ? 1 : 0;
    case 'achievements': return Math.min(1, x.achievements / u.count);
    case 'days': return Math.min(1, (x.activeDays ?? 0) / u.count);
    case 'points': return Math.min(1, balance / u.price);
    case 'premium': return x.premium ? 1 : 0;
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
    case 'days': return `Active day ${u.count}`;
    case 'points': return `${u.price.toLocaleString('en-US')} points`;
    case 'premium': return 'Premium';
  }
}

/** Cosmetics a level-up unlocks (shown on the level-up screen). */
export const unlockedAtLevel = (level: number) => COSMETICS.filter((c) => c.unlock.by === 'level' && c.unlock.level === level);

// ---- Finds ---------------------------------------------------------------------------------
// Small surprise rewards for showing up. The rule is fixed and listed in the wardrobe (an active day
// is any day you earned real XP; days don't need to be in a row), nothing is random, nothing can be
// bought, and missing days never takes one away.

/** Cosmetics found by active days, in the order they are found. */
export const FINDS = COSMETICS.filter((c): c is Cosmetic & { unlock: { by: 'days'; count: number } } => c.unlock.by === 'days').sort((a, b) => a.unlock.count - b.unlock.count);

/** How many distinct days have real XP on them. */
export const activeDays = (xp: { date: string; amount: number }[]) => new Set(xp.filter((e) => e.amount > 0).map((e) => e.date)).size;
