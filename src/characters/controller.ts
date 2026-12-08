// Which character clip plays, and when. Reactions come only from CONFIRMED state: an XP event the
// store has already written (habit saved, streak bonus granted), or an explicit call after a
// successful action. Every trigger carries a ref, and a ref plays at most once.

import { useEffect } from 'react';

import { useApp, type XpEvent } from '@/store/app';

import type { ClipName } from './clips';

type Listener = (clip: ClipName) => void;
const listeners = new Map<string, Set<Listener>>();
const played = new Set<string>();
const PLAYED_MAX = 300;

/** Play a reaction on every CharacterView listening on `channel`. Returns false if `ref` already played. */
export function playCharacter(clip: ClipName, opts: { ref?: string; channel?: string } = {}): boolean {
  const { ref, channel = 'home' } = opts;
  if (ref) {
    if (played.has(ref)) return false;
    played.add(ref);
    if (played.size > PLAYED_MAX) played.delete(played.values().next().value as string);
  }
  listeners.get(channel)?.forEach((l) => l(clip));
  return true;
}

export function subscribeCharacter(channel: string, l: Listener): () => void {
  let set = listeners.get(channel);
  if (!set) listeners.set(channel, (set = new Set()));
  set.add(l);
  return () => { set!.delete(l); };
}

/** The reaction an XP source earns. Null = no reaction (private sources, check-ins, reflections). */
export function clipForXp(ev: Pick<XpEvent, 'source'>): ClipName | null {
  switch (ev.source) {
    case 'habit':
    case 'habit-day':
    case 'task':
    case 'routine':
    case 'workout':
    case 'reading':
    case 'focus':
      return 'character_habit_complete';
    case 'streak':
    case 'milestone':
    case 'goal':
    case 'quest':
    case 'weekly':
    case 'boss':
      return 'character_victory';
    case 'comeback':
      return 'character_comeback';
    default:
      return null;
  }
}

/**
 * React to NEW XP events on `channel` (call once, on the screen that shows the character).
 * Events that existed before mount never replay. A level-up is left to the full-screen moment,
 * which plays character_level_up itself.
 */
export function useXpReactions(channel = 'home') {
  useEffect(() => {
    let seen = new Set(useApp.getState().xp.map((e) => e.id));
    return useApp.subscribe((s, prev) => {
      if (s.xp === prev.xp) return;
      const fresh = s.xp.filter((e) => !seen.has(e.id));
      seen = new Set(s.xp.map((e) => e.id));
      if (fresh.length === 0) return;
      // several at once (habit + streak bonus): play the biggest one only
      const clips = fresh.map((e) => ({ e, c: clipForXp(e) })).filter((x) => x.c);
      if (clips.length === 0) return;
      const rank = (c: ClipName | null) => (c === 'character_victory' ? 2 : c === 'character_comeback' ? 1 : 0);
      const best = clips.sort((a, b) => rank(b.c) - rank(a.c))[0];
      playCharacter(best.c!, { ref: `xp:${best.e.id}`, channel });
    });
  }, [channel]);
}
