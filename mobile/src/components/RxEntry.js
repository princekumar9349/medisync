import React from 'react';
import { TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../theme';
import { bg } from '../palette';
import { Text } from './Text';

/** A tappable row that opens a prescription screen. */
export default function RxEntry({ title, route, params, icon = 'document-text' }) {
  const navigation = useNavigation();
  return (
    <TouchableOpacity
      onPress={() => navigation.navigate(route, params)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, marginVertical: 4, borderRadius: 12, borderWidth: 1.5, borderColor: COLORS.brand600, backgroundColor: bg('#fff') }}
    >
      <Ionicons name={icon} size={20} color={COLORS.brand600} />
      <Text style={{ flexShrink: 1, color: COLORS.brand600, fontWeight: '700' }}>{title}</Text>
      <Ionicons name="chevron-forward" size={16} color={COLORS.brand600} />
    </TouchableOpacity>
  );
}
