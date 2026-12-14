/** Pick a date from a calendar. Value is 'YYYY-MM-DD' or ''. Past dates are disabled. */
import React, { useState } from 'react';
import { View, TouchableOpacity, Modal, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Chip, ui } from './RxUI';
import { COLORS } from '../../theme';
import { bg, fg } from '../../palette';
import { Text } from '../../components/Text';

const QUICK = [['3 days', 3], ['1 week', 7], ['2 weeks', 14], ['1 month', 30]];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

// Built from local parts: toISOString() would shift the day for Indian time
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const parse = (value) => { const [y, m, d] = value.split('-').map(Number); return new Date(y, m - 1, d); };

export const readableDate = (value) => {
  const d = parse(value);
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

export default function DateField({ label, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(startOfToday);
  const today = startOfToday();

  function show() {
    const base = value ? parse(value) : today;
    setMonth(new Date(base.getFullYear(), base.getMonth(), 1));
    setOpen(true);
  }

  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = [...Array(first.getDay()).fill(null), ...Array.from({ length: days }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1))];
  while (cells.length % 7) cells.push(null);
  const canGoBack = first > new Date(today.getFullYear(), today.getMonth(), 1);
  const shift = (n) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));

  const pickIn = (offset) => {
    const d = startOfToday();
    d.setDate(d.getDate() + offset);
    onChange(iso(d));
  };

  return (
    <View style={{ marginBottom: 10 }}>
      <Text style={ui.label}>{label}</Text>
      <TouchableOpacity style={styles.input} onPress={show} accessibilityRole="button" accessibilityLabel={`${label}: choose a date`}>
        <Ionicons name="calendar" size={20} color={COLORS.brand600} />
        <Text style={[ui.text, { flex: 1 }, !value && { color: COLORS.slate400 }]}>{value ? readableDate(value) : 'Choose from calendar'}</Text>
        {value ? (
          <TouchableOpacity onPress={() => onChange('')} hitSlop={12} accessibilityLabel="Clear date">
            <Ionicons name="close-circle" size={22} color={COLORS.slate400} />
          </TouchableOpacity>
        ) : null}
      </TouchableOpacity>
      <View style={[ui.row, { marginTop: 8 }]}>
        {QUICK.map(([text, offset]) => <Chip key={text} label={`In ${text}`} onPress={() => pickIn(offset)} />)}
      </View>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet}>
            <View style={styles.header}>
              <TouchableOpacity disabled={!canGoBack} onPress={() => shift(-1)} style={styles.arrow} accessibilityLabel="Previous month">
                <Ionicons name="chevron-back" size={24} color={canGoBack ? COLORS.slate800 : COLORS.slate200} />
              </TouchableOpacity>
              <Text style={styles.month}>{MONTHS[month.getMonth()]} {month.getFullYear()}</Text>
              <TouchableOpacity onPress={() => shift(1)} style={styles.arrow} accessibilityLabel="Next month">
                <Ionicons name="chevron-forward" size={24} color={COLORS.slate800} />
              </TouchableOpacity>
            </View>
            <View style={styles.grid}>
              {WEEKDAYS.map((d) => <Text key={d} style={[styles.cell, styles.weekday]}>{d}</Text>)}
              {cells.map((d, i) => {
                const past = d && d < today;
                const selected = d && iso(d) === value;
                return (
                  <TouchableOpacity key={i} style={styles.cell} disabled={!d || past} onPress={() => { onChange(iso(d)); setOpen(false); }}>
                    <View style={[styles.day, selected && styles.selected]}>
                      <Text style={[styles.dayText, past && { color: COLORS.slate200 }, selected && { color: fg('#fff') }]}>{d ? d.getDate() : ''}</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  input: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 14, backgroundColor: bg('#fff') },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 16 },
  sheet: { backgroundColor: bg('#fff'), borderRadius: 20, padding: 12 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  arrow: { padding: 10 },
  month: { fontSize: 18, fontWeight: '700', color: COLORS.slate800 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, height: 46, alignItems: 'center', justifyContent: 'center', textAlign: 'center' },
  weekday: { height: 28, fontSize: 13, color: COLORS.slate500, fontWeight: '600' },
  day: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  selected: { backgroundColor: COLORS.brand600 },
  dayText: { fontSize: 16, color: COLORS.slate800 },
});
