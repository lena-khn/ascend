// A character rig: parts cut from one illustration, placed in its pixel space, moved by bones.
// The model mirrors Spine (bones → slots → attachments) so the same parts could move to Spine later.

export type Part = { src: number; x: number; y: number; w: number; h: number };

export type CharacterRig = {
  id: string;
  /** Source canvas size in pixels; every coordinate below is in this space. */
  size: [number, number];
  /** Parents always come before children. */
  bones: { name: string; parent?: string; pivot: [number, number] }[];
  /** Back to front. `attachment` is the part shown at rest (null = nothing until a clip shows one). */
  slots: { name: string; bone: string; attachment: string | null }[];
  parts: Record<string, Part>;
};

/** Channels a clip or the idle layer can move, all additive on top of the rest pose. */
export type Channel = 'rot' | 'x' | 'y' | 'sx' | 'sy';
export const CHANNELS: Channel[] = ['rot', 'x', 'y', 'sx', 'sy'];

/** Framing crops in source pixels: [x, y, width, height]. */
export const FRAMING = {
  full: [150, 0, 820, 1536],
  thigh: [150, 0, 820, 1010],
  bust: [300, 0, 420, 560],
} as const;
export type Framing = keyof typeof FRAMING;

/** For each slot, the chain of bone indices from the root down to its bone. */
export function boneChains(rig: CharacterRig): number[][] {
  const index = new Map(rig.bones.map((b, i) => [b.name, i]));
  return rig.slots.map((s) => {
    const chain: number[] = [];
    let b: string | undefined = s.bone;
    while (b) {
      const i = index.get(b);
      if (i === undefined) throw new Error(`rig ${rig.id}: unknown bone ${b}`);
      chain.unshift(i);
      b = rig.bones[i].parent;
    }
    return chain;
  });
}
