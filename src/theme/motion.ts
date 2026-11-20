import { Easing } from 'react-native-reanimated';

// Calm, smooth motion. No bouncy springs. Every animation must respect reduce motion
// (use `useReducedMotion()` from react-native-reanimated and skip to the end state).

export const duration = {
  fast: 160,
  base: 240,
  slow: 420,
  fill: 700, // progress bars and XP counters
  celebrate: 900, // level-up and unlock moments
} as const;

export const easing = {
  standard: Easing.bezier(0.2, 0, 0, 1),
  enter: Easing.bezier(0, 0, 0, 1),
  exit: Easing.bezier(0.3, 0, 1, 1),
} as const;
