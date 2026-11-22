// ASCEND design tokens. Light, calm, premium: whitish-grey surfaces, graphite text and
// actions, one warm gold accent for rewards and top ranks, and selective frosted glass.

export const colors = {
  bgBase: '#EDEEF1', // soft whitish grey
  bgSurface: '#FFFFFF',
  bgElevated: '#E5E7EA',
  bgRaised: '#D9DCE0',
  borderSubtle: '#E1E3E7',
  borderStrong: '#CBCED4',
  textPrimary: '#17181B',
  textSecondary: '#555962',
  textTertiary: '#868A93',
  textOnAccent: '#FFFFFF',
  accent: '#1F2024', // graphite: primary actions and active states
  accentLight: '#3A3D44', // emphasis text and icons
  accentSoft: 'rgba(31, 32, 36, 0.07)',
  gold: '#B8892B', // the one warm accent: rewards, XP, top ranks
  goldSoft: 'rgba(184, 137, 43, 0.14)',
  success: '#3E8E6A',
  danger: '#C24848', // only for missed items
  rare: '#7A7F88',
  epic: '#555A66',
  legendary: '#B8892B',
  overlay: 'rgba(237, 238, 241, 0.86)',
  heroTop: '#FFFFFF', // hero card gradient: white into soft grey
  heroMid: '#F4F5F7',
  glass: 'rgba(255, 255, 255, 0.72)',
  glassCard: 'rgba(255, 255, 255, 0.68)', // frosted card
  glassBorder: 'rgba(255, 255, 255, 0.95)',
} as const;

// Life areas share one calm grey family so screens stay quiet.
export const pillarColors = {
  body: '#4F7F6E',
  mind: '#6D6896',
  discipline: '#3A3D44',
  spirit: '#8A8170',
  wellness: '#6E8B67',
  social: '#9A7457',
  growth: '#6B7079',
} as const;

export type Pillar = keyof typeof pillarColors;

// Soft accents for skill paths. Used only on journey nodes and badges; the app stays grey.
export const pathColors = {
  strength: '#4F8A74',
  discipline: '#4A4E58',
  intelligence: '#6F67A3',
  confidence: '#B27A4E',
  appearance: '#A8687F',
  productivity: '#4E8698',
  wealth: '#A88328',
  spirituality: '#7E7A9A',
  resilience: '#6E8F5F',
  creativity: '#8E6BAA',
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

/** Soft lift for the one thing that matters on a screen (iOS shadow, Android elevation). */
export const glow = { shadowColor: '#14161C', shadowOpacity: 0.14, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 6 } as const;

/** Gentle shadow for glass cards. */
export const soft = { shadowColor: '#14161C', shadowOpacity: 0.07, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 2 } as const;
