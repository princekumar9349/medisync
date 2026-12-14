/**
 * palette.ts — the website's colors, in a light and a dark version.
 *
 * Screens write the color they want in the usual Tailwind hex and pass it through
 * bg() / fg() / bd() / solid(). The call turns it into the matching website color
 * for the theme that is active.
 *
 * The theme is read once when the app starts (styles are built at import time),
 * so changing it reloads the app.
 */

import { Appearance } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export type ThemeMode = 'light' | 'dark' | 'system';
export const THEME_KEY = 'medisync_theme';

export function savedThemeMode(): ThemeMode {
  try {
    const mode = SecureStore.getItem(THEME_KEY);
    return mode === 'light' || mode === 'dark' ? mode : 'system';
  } catch {
    return 'system';
  }
}

const mode = savedThemeMode();
// Alerts, keyboards and date pickers follow the same choice.
Appearance.setColorScheme?.(mode === 'system' ? 'unspecified' : mode);
export const isDark = mode === 'dark' || (mode === 'system' && Appearance.getColorScheme() === 'dark');

type Family = 'slate' | 'brand' | 'violet' | 'emerald' | 'amber' | 'rose';
const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900];

// Website palette (web/src/app/globals.css), shades 50 → 900.
const WEB: Record<Family, string[]> = {
  slate:   ['#f7f8fc', '#f0f2f8', '#e6e9f0', '#d5dae5', '#99a2b3', '#727b8d', '#5a6477', '#3e475e', '#293248', '#1f2638'],
  brand:   ['#f2f4fb', '#e5edf8', '#d2dcef', '#b5c2e0', '#92a1cb', '#7889b9', '#6374a6', '#506091', '#3d4a72', '#2d3756'],
  violet:  ['#f4f2fc', '#eae7f8', '#d9d3f0', '#bdb5e2', '#a29ad2', '#877ec2', '#6e65a8', '#59508e', '#453d70', '#322c54'],
  emerald: ['#eef6f0', '#e7f1ea', '#cde0d2', '#a9c8b4', '#86b097', '#68997b', '#528265', '#3e6950', '#2f513d', '#213a2c'],
  amber:   ['#faf7f1', '#f7f2e9', '#e7decb', '#dac9ad', '#c7ad87', '#b69364', '#99764a', '#7d5f39', '#61492b', '#48351f'],
  rose:    ['#faf2f3', '#f5e5e7', '#e7c9ce', '#d6a4ac', '#c37c86', '#b25d69', '#9c4a55', '#803a44', '#662d36', '#4d2128'],
};

export const SURFACE = isDark ? '#191f2e' : '#ffffff';
const DARK_SLATE = ['#121621', '#222a3b', '#2c354a', '#3e475e', '#7c869c', '#99a2b3', '#b9c1d1', '#d5dae5', '#e9ecf4', '#f7f8fc'];

function hex2rgb(hex: string): number[] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

function mix(a: string, b: string, amount: number): string {
  const other = hex2rgb(b);
  return '#' + hex2rgb(a)
    .map((v, i) => Math.round(v * amount + other[i] * (1 - amount)).toString(16).padStart(2, '0'))
    .join('');
}

/** Which website family and shade a color corresponds to. */
function classify(hex: string): { family: Family; shade: number } {
  const [r, g, b] = hex2rgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;

  const greyBlue = h >= 195 && h <= 240 && (s < 0.35 || l < 0.2 || l > 0.96);
  const family: Family =
    s < 0.18 || greyBlue ? 'slate'
    : h < 20 || h >= 330 ? 'rose'
    : h < 70 ? 'amber'
    : h < 165 ? 'emerald'
    : h < 232 ? 'brand'
    : 'violet';

  // Lightness steps of the Tailwind scales the screens were written with.
  const steps = family === 'slate'
    ? [0.965, 0.945, 0.88, 0.75, 0.57, 0.42, 0.30, 0.22, 0.14]
    : [0.955, 0.915, 0.83, 0.73, 0.62, 0.50, 0.38, 0.28, 0.22];
  const index = steps.findIndex((limit) => l >= limit);
  return { family, shade: SHADES[index === -1 ? 9 : index] };
}

type Role = 'fg' | 'bg' | 'bd' | 'solid';

function themed(color: string, role: Role): string {
  if (typeof color !== 'string' || color[0] !== '#') return color;
  let hex = color.toLowerCase();
  if (hex.length === 4) hex = '#' + [...hex.slice(1)].map((c) => c + c).join('');
  const alpha = hex.length === 9 ? hex.slice(7) : '';
  hex = hex.slice(0, 7);

  if (hex === '#ffffff') {
    if (role === 'bg') return SURFACE + alpha;
    if (role === 'bd' && isDark) return DARK_SLATE[2] + alpha;
    return hex + alpha; // white text and icons sit on colored fills
  }
  if (hex === '#000000') return (role === 'fg' && isDark ? DARK_SLATE[9] : hex) + alpha;

  const { family, shade } = classify(hex);
  const i = SHADES.indexOf(shade);
  const web = WEB[family];
  const clamped = family === 'slate' ? i : Math.min(i, 6); // fills never darker than the website's buttons

  if (!isDark) return web[role === 'fg' || role === 'bd' ? i : clamped] + alpha;

  if (family === 'slate') {
    if (role === 'fg') return DARK_SLATE[i <= 2 ? 8 : i] + alpha; // light text stays light
    if (role === 'bg') return (i >= 7 ? '#0f131d' : DARK_SLATE[Math.min(i, 3)]) + alpha;
    return DARK_SLATE[i >= 7 ? 3 : Math.min(i + (i < 2 ? 2 : 0), 3)] + alpha;
  }
  if (role === 'solid') return web[5] + alpha;
  if (role === 'fg') return web[i <= 2 ? i : i <= 4 ? 4 : 3] + alpha;
  const base = web[5];
  if (i <= 2) return mix(base, '#191f2e', (role === 'bd' ? [0.35, 0.4, 0.45] : [0.13, 0.2, 0.3])[i]) + alpha;
  return web[Math.min(Math.max(i, 4), 6)] + alpha;
}

/** Text and icon color. */
export const fg = (color: string) => themed(color, 'fg');
/** Background and gradient color. */
export const bg = (color: string) => themed(color, 'bg');
/** Border color. */
export const bd = (color: string) => themed(color, 'bd');
/** Accent used both as a fill and as text. */
export const solid = (color: string) => themed(color, 'solid');

/** A full Tailwind-style scale for COLORS. In dark mode light and dark ends swap. */
export function scale(family: Family): Record<number, string> {
  const web = WEB[family];
  const values = !isDark ? web
    : family === 'slate' ? DARK_SLATE
    : [
        mix(web[5], '#191f2e', 0.13), mix(web[5], '#191f2e', 0.2), mix(web[5], '#191f2e', 0.3),
        mix(web[5], '#191f2e', 0.45), web[4], web[5], web[5], web[3], web[2], web[1],
      ];
  return Object.fromEntries(SHADES.map((shade, i) => [shade, values[i]]));
}
