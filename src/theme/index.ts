// ASCEND design tokens. Mirrors the Figma file "ASCEND — Self-Improvement RPG"
// (collections "ASCEND Color" and "ASCEND Number", text styles). Dark only.

export const colors = {
  bgBase: '#050505',
  bgSurface: '#141416', // cards: flat grey panels on black, no outline
  bgElevated: '#1D1D20',
  bgRaised: '#2A2A2E',
  borderSubtle: '#1C1C1F',
  borderStrong: '#36363B',
  textPrimary: '#F2F2F2',
  textSecondary: '#A3A3A3',
  textTertiary: '#6B6B6B',
  textOnAccent: '#FFFFFF',
  accent: '#1E56F0', // dark blue: the one accent colour, used with a soft glow
  accentLight: '#5B8CFF',
  accentSoft: 'rgba(30, 86, 240, 0.16)',
  success: '#5B8CFF',
  danger: '#FF5A67', // only for missed items
  rare: '#7FA4FF',
  epic: '#A9BCEB',
  legendary: '#E6ECF7',
  overlay: 'rgba(5, 5, 5, 0.72)',
  heroTop: '#0B1A4A', // hero card gradient, dark blue into black
  heroMid: '#0A0F22',
  glass: 'rgba(255, 255, 255, 0.12)',
  glassCard: 'rgba(255, 255, 255, 0.045)', // frosted card over the ambient glow
  glassBorder: 'rgba(255, 255, 255, 0.09)',
} as const;

// Life areas share one blue-grey family so screens stay calm and clean.
export const pillarColors = {
  body: '#5B8CFF',
  mind: '#7FA4FF',
  discipline: '#3F74FF',
  spirit: '#9DB0E0',
  wellness: '#6E93D6',
  social: '#8C9BB8',
  growth: '#5E7BB0',
} as const;

export type Pillar = keyof typeof pillarColors;

// Soft accents for skill paths. Used only on journey nodes and badges; the app stays dark blue.
export const pathColors = {
  strength: '#5FA38E',
  discipline: '#5B8CFF',
  intelligence: '#9284C8',
  confidence: '#D0946A',
  appearance: '#C98AA4',
  productivity: '#5AA3BF',
  wealth: '#C9A85A',
  spirituality: '#A3B4DE',
  resilience: '#86AD7E',
  creativity: '#B596D1',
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

/** Soft blue glow for the one thing that matters on a screen (iOS shadow, Android elevation). */
export const glow = { shadowColor: '#1E56F0', shadowOpacity: 0.55, shadowRadius: 18, shadowOffset: { width: 0, height: 0 }, elevation: 10 } as const;
