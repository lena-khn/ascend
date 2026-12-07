// ASCEND design tokens, taken from the approved welcome screen (Kael in cold blue light):
// black and blue-black charcoal surfaces, white type and white primary buttons, one restrained
// steel-blue accent for progress, highlights and the active state. Nothing else glows.

/** The one ASCEND accent: the steel blue of Kael's jacket piping and rim light. */
export const steel = '#8FB0E8';

export const colors = {
  bgBase: '#000000',
  bgSurface: '#0E1014', // cards and panels: charcoal with a cold cast
  bgElevated: '#161A20',
  bgRaised: '#20252D',
  borderSubtle: '#1A1E25',
  borderStrong: '#2A303A',
  textPrimary: '#F4F6FA',
  textSecondary: '#A7ADB8',
  textTertiary: '#6E7685',
  textOnAccent: '#000000', // black text on white buttons
  accent: '#FFFFFF', // primary buttons and the selected tab: white, as on the welcome screen
  accentLight: steel, // highlights, labels, icons that need attention
  accentSoft: 'rgba(143, 176, 232, 0.10)',
  steel,
  steelDeep: '#4F74B8', // the dark end of progress fills
  steelGlow: 'rgba(143, 176, 232, 0.16)',
  gold: '#D6B56A', // legendary and boss rewards only
  goldSoft: 'rgba(214, 181, 106, 0.12)',
  success: '#7FC79C',
  danger: '#FF6B6B', // only for missed items
  rare: '#8FB0E8',
  epic: '#B7A6E6',
  legendary: '#D6B56A',
  overlay: 'rgba(0, 0, 0, 0.86)',
  heroTop: '#12161D', // hero gradients: cold charcoal into black
  heroMid: '#0A0C10',
  glass: 'rgba(14, 16, 20, 0.78)',
  glassCard: 'rgba(160, 180, 220, 0.035)', // quiet panel on black
  glassBorder: 'rgba(160, 180, 220, 0.09)',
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
export const radius = { sm: 6, md: 10, lg: 12, xl: 14, xxl: 18, pill: 999 } as const;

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
  poster: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 33, letterSpacing: -0.8 }, // big titles
  timer: { fontFamily: fonts.display, fontSize: 64, lineHeight: 68, letterSpacing: -2 },
  // Numbers: the body typeface with tabular figures, so stats line up without a "terminal" look.
  hudXL: { fontFamily: fonts.bold, fontSize: 44, lineHeight: 50, letterSpacing: -1.5, fontVariant: ['tabular-nums'] },
  hudL: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 32, letterSpacing: -0.8, fontVariant: ['tabular-nums'] },
  hudM: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, fontVariant: ['tabular-nums'] },
  // Small labels ("eyebrows"): quiet, slightly spaced, never shouty.
  hudS: { fontFamily: fonts.semibold, fontSize: 11, lineHeight: 15, letterSpacing: 0.6 },
} as const;

export type TypeVariant = keyof typeof type;

/** Lift for the one thing that matters on a screen: a plain drop shadow, no glow. */
export const glow = { shadowColor: '#000000', shadowOpacity: 0.35, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 4 } as const;

/** Gentle depth for glass cards on black. */
export const soft = { shadowColor: '#000000', shadowOpacity: 0.5, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 2 } as const;
