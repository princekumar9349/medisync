/** One medicine's inputs, shared by the prescription form and the saved list. */
import React from 'react';
import { View } from 'react-native';
import { Field, Chip, ui } from './RxUI';

let nextKey = 1;

export const TIMES = [['morning', 'Morning'], ['afternoon', 'Afternoon'], ['night', 'Night'], ['sos', 'SOS']];

export const toForm = (saved = {}) => ({
  name: '', dosage: '', morning: true, afternoon: false, night: false, sos: false, instructions: '',
  ...saved,
  duration_days: String(saved.duration_days ?? 5),
  key: nextKey++,
});

export const toPayload = ({ key, ...m }) => ({ ...m, name: m.name.trim(), duration_days: Number(m.duration_days) });

export function medicineProblem(m) {
  if (!m.name.trim()) return 'Every medicine needs a name.';
  if (!TIMES.some(([k]) => m[k])) return `Choose when to take ${m.name}.`;
  const days = Number(m.duration_days);
  if (!Number.isInteger(days) || days < 1 || days > 365) return `Days for ${m.name} must be 1 to 365.`;
  return null;
}

export default function MedicineFields({ medicine: m, onChange }) {
  return (
    <>
      <Field label="Name *" value={m.name} onChangeText={(name) => onChange({ name })} />
      <View style={ui.row}>
        <Field label="Dose" style={{ flex: 1 }} value={m.dosage} onChangeText={(dosage) => onChange({ dosage })} placeholder="500 mg" />
        <Field label="Days" style={{ width: 80 }} value={m.duration_days} keyboardType="number-pad" onChangeText={(duration_days) => onChange({ duration_days })} />
      </View>
      <View style={[ui.row, { marginBottom: 10 }]}>
        {TIMES.map(([key, label]) => <Chip key={key} label={label} active={m[key]} onPress={() => onChange({ [key]: !m[key] })} />)}
      </View>
      <Field label="Instructions" value={m.instructions} onChangeText={(instructions) => onChange({ instructions })} placeholder="After food" />
    </>
  );
}
