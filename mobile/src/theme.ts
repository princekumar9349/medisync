/**
 * theme.js — Medisync Design System for React Native
 * 
 * All colors, typography, spacing, and shared StyleSheet fragments.
 * Clean Medical Theme — Teal/Green + White
 */

import { StyleSheet, Platform } from 'react-native';
import { scale, isDark, SURFACE } from './palette';

// ─── Color Palette ─────────────────────────────────────────────────────────────
// The website's palette; see palette.ts for the dark version.
const brand = scale('brand');
const emerald = scale('emerald');
const amber = scale('amber');
const rose = scale('rose');
const slate = scale('slate');

const named = (prefix: string, values: Record<number, string>, shades: number[]) =>
  Object.fromEntries(shades.map((s) => [`${prefix}${s}`, values[s]]));

const ALL = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900];

export const COLORS = {
  ...named('brand', brand, ALL),
  ...named('emerald', emerald, ALL),
  ...named('amber', amber, ALL),
  ...named('red', rose, ALL),
  ...named('slate', slate, ALL),

  // Utility
  white:       '#FFFFFF', // text and icons on colored fills; use `surface` for backgrounds
  black:       '#000000',
  transparent: 'transparent',
  surface:     SURFACE,

  // Backgrounds
  bgLight:   isDark ? '#121621' : '#f7f8fc',
  bgDoctor:  isDark ? '#121621' : '#f7f8fc',

  // Borders
  border:      isDark ? '#2c354a' : '#e6e9f0',
  borderLight: isDark ? '#222a3b' : '#f0f2f8',
} as Record<string, string>;


// ─── Typography ────────────────────────────────────────────────────────────────
export const FONTS = {
  xs:   11,
  sm:   13,
  base: 15,
  lg:   18,
  xl:   22,
  '2xl': 26,
  '3xl': 32,

  normal:    '400',
  medium:    '500',
  semibold:  '600',
  bold:      '700',
  extrabold: '800',
} as const;

// ─── Spacing ───────────────────────────────────────────────────────────────────
export const SPACING = {
  xs:  4,
  sm:  8,
  md:  12,
  lg:  16,
  xl:  24,
  '2xl': 32,
  '3xl': 40,
};

// ─── Border Radius ─────────────────────────────────────────────────────────────
export const RADIUS = {
  sm:   12,
  md:   16,
  lg:   20,
  xl:   24,
  full: 9999,
};

// ─── Shadows ───────────────────────────────────────────────────────────────────
export const SHADOW = {
  sm: Platform.select({
    ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 3 },
    android: { elevation: 1 },
  }),
  md: Platform.select({
    ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8 },
    android: { elevation: 3 },
  }),
  lg: Platform.select({
    ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 16 },
    android: { elevation: 6 },
  }),
};

// ─── Animation Tokens ──────────────────────────────────────────────────────────
export const ANIMATION = {
  // Durations (ms)
  fast:   150,
  normal: 250,
  slow:   400,
  // Standard easing for healthcare-grade motion (no bounce)
  easeOut: 'ease-out',
};

// ─── Semantic Color Aliases ────────────────────────────────────────────────────
// Use these in components instead of raw COLORS.brand600 etc.
// This makes intent clear and future re-theming trivial.
export const SEMANTIC = {
  success:       COLORS.emerald600,
  successBg:     COLORS.emerald50,
  successBorder: COLORS.emerald200,
  warning:       COLORS.amber600,
  warningBg:     COLORS.amber50,
  warningBorder: COLORS.amber200,
  danger:        COLORS.red600,
  dangerBg:      COLORS.red50,
  dangerBorder:  COLORS.red200,
  info:          COLORS.brand600,
  infoBg:        COLORS.brand50,
  infoBorder:    COLORS.brand200,
  surface:       COLORS.surface,
  surfaceAlt:    COLORS.bgLight,
  textPrimary:   COLORS.slate800,
  textSecondary: COLORS.slate500,
  textMuted:     COLORS.slate400,
  border:        COLORS.border,
};

// ─── Touch Target Sizes ────────────────────────────────────────────────────────
// Per Apple HIG & Google Material: minimum 44×44pt for all interactive targets.
// Critical for elderly mode and accessibility compliance.
export const TOUCH = {
  min: 44,     // Minimum dimension for any tappable element
  comfortable: 48,
  large: 56,   // For primary actions (SOS, Save, Confirm)
};

// ─── Typography Line Heights ───────────────────────────────────────────────────
export const LINE_HEIGHT = {
  tight:   1.2,  // Use for headings (multiply by fontSize)
  normal:  1.5,  // Body text
  relaxed: 1.75, // Multi-line medical instructions / descriptions
};

// ─── Shared Styles ─────────────────────────────────────────────────────────────
export const S = StyleSheet.create({
  // Cards — clean bordered style
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
  },
  cardElevated: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
    ...SHADOW.md,
  },
  cardBordered: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
  },

  // Buttons
  btnPrimary: {
    backgroundColor: COLORS.brand600,
    borderRadius: RADIUS.full,
    paddingVertical: 14,
    paddingHorizontal: SPACING.xl,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  btnPrimaryText: {
    color: COLORS.white,
    fontSize: FONTS.base,
    fontWeight: FONTS.bold,
  },
  btnSecondary: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.brand200,
    borderRadius: RADIUS.full,
    paddingVertical: 14,
    paddingHorizontal: SPACING.xl,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  btnSecondaryText: {
    color: COLORS.brand600,
    fontSize: FONTS.base,
    fontWeight: FONTS.bold,
  },

  // Inputs
  input: {
    backgroundColor: COLORS.slate50,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingVertical: 14,
    paddingHorizontal: SPACING.xl,
    fontSize: FONTS.base,
    color: COLORS.slate800,
  },
  inputFocused: {
    borderColor: COLORS.brand500,
    backgroundColor: COLORS.surface,
  },

  // Clean Header Bar (replaces blue header)
  headerBar: {
    backgroundColor: COLORS.surface,
    paddingTop: Platform.OS === 'ios' ? 56 : 48,
    paddingBottom: SPACING.lg,
    paddingHorizontal: SPACING.xl,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerTitle: {
    fontSize: FONTS['2xl'],
    fontWeight: FONTS.bold,
    color: COLORS.slate800,
  },
  headerSubtitle: {
    fontSize: FONTS.sm,
    color: COLORS.slate500,
    marginTop: 2,
  },

  screen: { flex: 1, backgroundColor: COLORS.bgLight },
  screenDoctor: { flex: 1, backgroundColor: COLORS.bgLight },
  scrollContent: { padding: SPACING.lg, paddingBottom: 110 },


  // Flex helpers
  row: { flexDirection: 'row', alignItems: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  center: { alignItems: 'center', justifyContent: 'center' },
  flex1: { flex: 1 },

  // Text
  sectionTitle: {
    fontSize: FONTS.sm,
    fontWeight: FONTS.bold,
    color: COLORS.brand700,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: SPACING.sm,
  },
  label: {
    fontSize: FONTS.sm,
    fontWeight: FONTS.bold,
    color: COLORS.slate700,
    marginBottom: 6,
    marginLeft: 4,
  },

  // Badge
  badge: {
    borderRadius: RADIUS.full,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignSelf: 'flex-start',
  },

  // Divider
  divider: { height: 1, backgroundColor: COLORS.border, marginVertical: SPACING.md },
});
