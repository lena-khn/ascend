import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

import { useApp } from '@/store/app';

// Small reward sounds. Off when the user turns Sounds off in Settings, silent when the phone
// is on silent, and they mix with music instead of stopping it.

const SOURCES = {
  complete: require('@/assets/sounds/complete.wav'),
  levelup: require('@/assets/sounds/levelup.wav'),
} as const;

const players: Partial<Record<keyof typeof SOURCES, AudioPlayer>> = {};
let ready = false;

export function playSound(name: keyof typeof SOURCES) {
  if (!useApp.getState().prefs.sound) return;
  try {
    if (!ready) { ready = true; setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {}); }
    const p = players[name] ?? (players[name] = createAudioPlayer(SOURCES[name]));
    p.seekTo(0).catch(() => {});
    p.play();
  } catch {
    // Sound is a nice extra; never let it break a celebration.
  }
}
