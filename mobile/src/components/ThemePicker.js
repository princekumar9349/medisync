/**
 * components/ThemePicker.js — Light / Dark / Auto switch.
 */

import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { reloadAppAsync } from 'expo';
import { Text } from './Text';
import { THEME_KEY, savedThemeMode, bg, fg, bd } from '../palette';

const OPTIONS = [
  { mode: 'light', label: 'Light', icon: 'sunny-outline' },
  { mode: 'dark', label: 'Dark', icon: 'moon-outline' },
  { mode: 'system', label: 'Auto', icon: 'phone-portrait-outline' },
];

export default function ThemePicker({ style }) {
  const current = savedThemeMode();

  const choose = async (mode) => {
    if (mode === current) return;
    await SecureStore.setItemAsync(THEME_KEY, mode);
    await reloadAppAsync(); // styles are built at start-up
  };

  return (
    <View style={[styles.row, style]} accessibilityRole="radiogroup">
      {OPTIONS.map(({ mode, label, icon }) => {
        const active = mode === current;
        return (
          <TouchableOpacity
            key={mode}
            style={[styles.option, active && styles.active]}
            onPress={() => choose(mode)}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            accessibilityLabel={`${label} theme`}
          >
            <Ionicons name={icon} size={16} color={active ? '#ffffff' : fg('#64748B')} />
            <Text style={[styles.label, active && styles.activeLabel]}>{label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: bd('#E2E8F0'),
    backgroundColor: bg('#F1F5F9'),
  },
  option: {
    flex: 1,
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
  },
  active: { backgroundColor: bg('#0D9488') },
  label: { fontSize: 13, fontWeight: '700', color: fg('#64748B') },
  activeLabel: { color: '#ffffff' },
});
