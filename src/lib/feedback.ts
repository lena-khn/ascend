import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { playSound } from '@/lib/sound';
import { useApp } from '@/store/app';

// One place that decides how each moment *feels*: which haptic and which sound, and how strong.
// The ladder is deliberate: the more a moment means, the more it says, and the everyday tap stays
// almost silent so the big moments still feel big. Settings → Haptics and Settings → Sounds turn
// each half off; web gets no haptics (no API), and sounds are silent when the phone is on silent.

export type Moment =
  /** A habit ticked off: a light tap and a soft glass tick. */
  | 'check'
  /** A guided mission or the whole day finished: a success buzz and the completion chime. */
  | 'mission'
  /** A streak milestone, skill-path level or achievement: medium tap and the two-note reward. */
  | 'milestone'
  /** A cosmetic found by real progress: same as a milestone, a touch louder. */
  | 'unlock'
  /** Level, rank or boss: a firm double pulse and the level-up sound. */
  | 'levelUp'
  /** Something undone: a single soft selection tick, no sound. */
  | 'undo';

const hapticsOn = () => Platform.OS !== 'web' && useApp.getState().prefs.haptics !== false;

function buzz(moment: Moment) {
  if (!hapticsOn()) return;
  try {
    switch (moment) {
      case 'check': Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); break;
      case 'undo': Haptics.selectionAsync(); break;
      case 'mission': Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); break;
      case 'milestone':
      case 'unlock': Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); break;
      case 'levelUp':
        // Two beats: a firm hit as the screen opens, then the success pattern as the title lands.
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        setTimeout(() => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); }, 220);
        break;
    }
  } catch {
    // A missing vibration motor must never break the moment.
  }
}

const SOUND: Record<Moment, [Parameters<typeof playSound>[0], number] | null> = {
  check: ['tick', 0.7],
  undo: null,
  mission: ['complete', 1],
  milestone: ['unlock', 0.85],
  unlock: ['unlock', 1],
  levelUp: ['levelup', 1],
};

/** Play the haptic and the sound that belong to `moment` (each respects its own setting). */
export function feel(moment: Moment) {
  buzz(moment);
  const s = SOUND[moment];
  if (s) playSound(s[0], s[1]);
}
