/** Small shared building blocks for the prescription screens. */
import React from 'react';
import { View, TouchableOpacity, ScrollView, KeyboardAvoidingView, ActivityIndicator, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../../theme';
import { bg, fg } from '../../palette';
import { Text, TextInput } from '../../components/Text';

export function Screen({ title, children }) {
  const navigation = useNavigation();
  return (
    <SafeAreaView style={ui.screen}>
      <View style={ui.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={12} accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={22} color={COLORS.slate800} />
        </TouchableOpacity>
        <Text style={ui.title} numberOfLines={1}>{title}</Text>
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Card({ title, children }) {
  return (
    <View style={ui.card}>
      {title ? <Text style={ui.cardTitle}>{title}</Text> : null}
      {children}
    </View>
  );
}

export function Field({ label, style, ...props }) {
  return (
    <View style={[{ marginBottom: 10 }, style]}>
      <Text style={ui.label}>{label}</Text>
      <TextInput style={[ui.input, props.multiline && ui.multiline]} placeholderTextColor={COLORS.slate400} {...props} />
    </View>
  );
}

export function Chip({ label, active, onPress }) {
  return (
    <TouchableOpacity style={[ui.chip, active && ui.chipActive]} onPress={onPress}>
      <Text style={[ui.chipText, active && { color: fg('#fff') }]}>{label}</Text>
    </TouchableOpacity>
  );
}

export function Button({ title, icon, onPress, busy, outline, danger }) {
  const color = danger ? COLORS.red600 : COLORS.brand600;
  return (
    <TouchableOpacity
      style={[ui.button, { borderColor: color, backgroundColor: outline ? bg('#fff') : color, opacity: busy ? 0.6 : 1 }]}
      onPress={onPress}
      disabled={busy}
    >
      {busy ? <ActivityIndicator color={outline ? color : fg('#fff')} /> : (
        <>
          {icon ? <Ionicons name={icon} size={18} color={outline ? color : fg('#fff')} /> : null}
          <Text style={[ui.buttonText, { color: outline ? color : fg('#fff') }]}>{title}</Text>
        </>
      )}
    </TouchableOpacity>
  );
}

export const ui = StyleSheet.create({
  screen: { flex: 1, backgroundColor: bg('#F8FAFC') },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, backgroundColor: bg('#fff'), borderBottomWidth: 1, borderBottomColor: COLORS.border },
  title: { flex: 1, fontSize: 18, fontWeight: '700', color: COLORS.slate800 },
  content: { padding: 16, paddingBottom: 48, gap: 12 },
  card: { backgroundColor: bg('#fff'), borderRadius: 14, padding: 14, borderWidth: 1, borderColor: COLORS.border },
  cardTitle: { fontSize: 17, fontWeight: '700', color: COLORS.slate800, marginBottom: 10 },
  label: { fontSize: 14, color: COLORS.slate600, marginBottom: 5, fontWeight: '600' },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: COLORS.slate800, backgroundColor: bg('#fff') },
  multiline: { minHeight: 72, textAlignVertical: 'top' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  chip: { borderWidth: 1, borderColor: COLORS.brand600, borderRadius: 99, paddingHorizontal: 16, paddingVertical: 10 },
  chipActive: { backgroundColor: COLORS.brand600 },
  chipText: { color: COLORS.brand600, fontWeight: '600', fontSize: 14 },
  button: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderRadius: 14, paddingVertical: 15, marginTop: 4 },
  buttonText: { fontWeight: '700', fontSize: 16 },
  text: { fontSize: 16, color: COLORS.slate800, lineHeight: 23 },
  muted: { fontSize: 14, color: COLORS.slate500, lineHeight: 21 },
});
