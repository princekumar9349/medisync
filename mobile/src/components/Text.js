/**
 * components/Text.js
 *
 * <Text> and <TextInput> in the website's font (Plus Jakarta Sans).
 * Import these instead of the React Native ones.
 *
 * If the font package is not installed the app keeps the system font:
 *   npx expo install @expo-google-fonts/plus-jakarta-sans
 */

import React, { createContext, useContext } from 'react';
import { Text as RNText, TextInput as RNTextInput, StyleSheet } from 'react-native';
import { fg } from '../palette';

export const fontFiles = {};
try {
  const fonts = require('@expo-google-fonts/plus-jakarta-sans');
  fontFiles.Jakarta400 = fonts.PlusJakartaSans_400Regular;
  fontFiles.Jakarta500 = fonts.PlusJakartaSans_500Medium;
  fontFiles.Jakarta600 = fonts.PlusJakartaSans_600SemiBold;
  fontFiles.Jakarta700 = fonts.PlusJakartaSans_700Bold;
  fontFiles.Jakarta800 = fonts.PlusJakartaSans_800ExtraBold;
} catch {
  // Font package not installed: system font.
}

const hasFont = Boolean(fontFiles.Jakarta400);
const WEIGHTS = { normal: 400, bold: 700, 900: 800, 100: 400, 200: 400, 300: 400 };

function withFont(style, nested) {
  const flat = StyleSheet.flatten(style) || {};
  if (!hasFont || flat.fontFamily) return style;
  // Text inside text inherits its parent's weight unless it sets its own.
  if (nested && !flat.fontWeight) return style;
  const weight = WEIGHTS[flat.fontWeight] || Number(flat.fontWeight) || 400;
  return [style, { fontFamily: `Jakarta${weight}`, fontWeight: 'normal' }];
}

const Nested = createContext(false);

export function Text({ style, ...props }) {
  const nested = useContext(Nested);
  // Without a color React Native draws black, which disappears on the dark theme.
  const base = nested ? style : [{ color: fg('#1E293B') }, style];
  return (
    <Nested.Provider value>
      <RNText {...props} style={withFont(base, nested)} />
    </Nested.Provider>
  );
}

export function TextInput({ style, placeholderTextColor, ...props }) {
  return (
    <RNTextInput
      {...props}
      placeholderTextColor={placeholderTextColor || fg('#94A3B8')}
      style={withFont([{ color: fg('#1E293B') }, style], false)}
    />
  );
}
