import { rankFromXp } from '@/lib/xp';

// Original character art in three evolution stages (generated for ASCEND, not based on any existing character).
export const HERO_IMAGES = [
  require('@/assets/images/hero-1.jpg'),
  require('@/assets/images/hero-2.jpg'),
  require('@/assets/images/hero-3.jpg'),
] as const;

export const HERO_STAGES = ['Recruit', 'Vanguard', 'Ascendant'] as const;

/** Stage 0 for Beginner/Rookie, 1 for Grinder/Disciplined, 2 for Elite and above. */
export function heroStage(totalXp: number) {
  const i = rankFromXp(totalXp).index;
  const stage = i <= 1 ? 0 : i <= 3 ? 1 : 2;
  return { stage, name: HERO_STAGES[stage], image: HERO_IMAGES[stage] };
}
