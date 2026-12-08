import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

import { useApp } from '@/store/app';

// Small reward sounds. Off when the user turns Sounds off in Settings, silent when the phone
// is on silent, and they mix with music instead of stopping it.

const SOURCES = {
  complete: require('@/assets/sounds/complete.wav'),
  levelup: require('@/assets/sounds/levelup.wav'),
  // Made by scripts/sounds/make-sounds.mjs: a soft habit tick and a two-note "reward found".
  tick: require('@/assets/sounds/tick.wav'),
  unlock: require('@/assets/sounds/unlock.wav'),
} as const;

const players: Partial<Record<keyof typeof SOURCES, AudioPlayer>> = {};
let ready = false;

/** Sound volume, 0–1 (Settings → Sounds). Older saves have no volume yet: a calm default. */
export const soundVolume = () => {
  const p = useApp.getState().prefs;
  return p.sound ? Math.max(0, Math.min(1, p.soundVolume ?? 0.6)) : 0;
};

export type SoundName = keyof typeof SOURCES;

export function playSound(name: SoundName, gain = 1) {
  const volume = soundVolume() * gain;
  if (volume <= 0) return;
  try {
    if (!ready) { ready = true; setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {}); }
    const p = players[name] ?? (players[name] = createAudioPlayer(SOURCES[name]));
    p.volume = volume;
    p.seekTo(0).catch(() => {});
    p.play();
  } catch {
    // Sound is a nice extra; never let it break a celebration.
  }
}
