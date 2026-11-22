// ASCEND design tokens. Black and dark grey surfaces; white is the accent and the button
// colour. Frosted glass is used sparingly for depth.

export const colors = {
  bgBase: '#000000',
  bgSurface: '#121212',
  bgElevated: '#1B1B1B',
  bgRaised: '#2A2A2A',
  borderSubtle: '#202020',
  borderStrong: '#343434',
  textPrimary: '#F5F5F5',
  textSecondary: '#A3A3A3',
  textTertiary: '#6B6B6B',
  textOnAccent: '#000000', // black text on white buttons
  accent: '#FFFFFF', // white: buttons, active states, highlights
  accentLight: '#E6E6E6',
  accentSoft: 'rgba(255, 255, 255, 0.08)',
  gold: '#FFFFFF', // reward highlight (kept as a separate token so it can change later)
  goldSoft: 'rgba(255, 255, 255, 0.10)',
  success: '#7FC79C',
  danger: '#FF6B6B', // only for missed items
  rare: '#9A9A9A',
  epic: '#C8C8C8',
  legendary: '#FFFFFF',
  overlay: 'rgba(0, 0, 0, 0.82)',
  heroTop: '#1E1E1E', // hero card gradient: dark grey into black
  heroMid: '#101010',
  glass: 'rgba(24, 24, 24, 0.72)',
  glassCard: 'rgba(255, 255, 255, 0.05)', // frosted card on black
  glassBorder: 'rgba(255, 255, 255, 0.09)',
} as const;

// Life areas share one grey family so screens stay quiet.
export const pillarColors = {
  body: '#BDBDBD',
  mind: '#D6D6D6',
  discipline: '#FFFFFF',
  spirit: '#C9C9C9',
  wellness: '#B0B0B0',
  social: '#A3A3A3',
  growth: '#8F8F8F',
} as const;

export type Pillar = keyof typeof pillarColors;

// Soft accents for skill paths. Used only on journey nodes and badges; the app stays black and white.
export const pathColors = {
  strength: '#7FB8A3',
  discipline: '#FFFFFF',
  intelligence: '#A69CD6',
  confidence: '#D9A07A',
  appearance: '#D495AD',
  productivity: '#7FB8CC',
  wealth: '#D6B56A',
  spirituality: '#B0B4D6',
  resilience: '#9CC28E',
  creativity: '#BE9CD9',
} as const;

/** Hex colour with alpha, e.g. tint('#2F6BFF', 0.16). */
export function tint(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export const space = { 4: 4, 8: 8, 12: 12, 16: 16, 20: 20, 24: 24, 32: 32, 40: 40 } as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, pill: 999 } as const;

/** Horizontal screen padding used across all screens. */
export const gutter = 20;

export const fonts = {
  display: 'Unbounded_700Bold',
  displaySemi: 'Unbounded_600SemiBold',
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  hud: 'SpaceMono_700Bold',
  hudSemi: 'SpaceMono_400Regular',
} as const;

export const type = {
  displayXL: { fontFamily: fonts.display, fontSize: 40, lineHeight: 44, letterSpacing: -1 },
  displayL: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 36, letterSpacing: -1 },
  displayM: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 30, letterSpacing: -0.8 },
  headingL: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 26, letterSpacing: -0.2 },
  headingM: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, letterSpacing: -0.1 },
  headingS: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20 },
  bodyL: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  bodyM: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  bodyMStrong: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  bodyS: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },
  caption: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 14, letterSpacing: 0.2 },
  poster: { fontFamily: fonts.display, fontSize: 28, lineHeight: 30, letterSpacing: -0.6 }, // big uppercase titles
  timer: { fontFamily: fonts.display, fontSize: 64, lineHeight: 68, letterSpacing: -2 },
  hudXL: { fontFamily: fonts.hud, fontSize: 44, lineHeight: 48 },
  hudL: { fontFamily: fonts.hud, fontSize: 28, lineHeight: 32 },
  hudM: { fontFamily: fonts.hud, fontSize: 17, lineHeight: 22 },
  hudS: { fontFamily: fonts.hudSemi, fontSize: 12, lineHeight: 16, letterSpacing: 1 },
} as const;

export type TypeVariant = keyof typeof type;

/** Soft white glow for the one thing that matters on a screen (iOS shadow, Android elevation). */
export const glow = { shadowColor: '#FFFFFF', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 0 }, elevation: 6 } as const;

/** Gentle depth for glass cards on black. */
export const soft = { shadowColor: '#000000', shadowOpacity: 0.5, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 2 } as const;
