/** One medicine on an issued prescription; the doctor can stop it with a reason. */
import React, { useState } from 'react';
import { View, TouchableOpacity, Alert } from 'react-native';
import { Button, Chip, Field, ui } from './RxUI';
import { COLORS } from '../../theme';
import { bg } from '../../palette';
import { Text } from '../../components/Text';

const REASONS = ['Side effect', 'Allergy', 'Recovered', 'Not working', 'Changing medicine'];

const timing = (m) =>
  [m.morning && '🌅 Morning', m.afternoon && '☀️ Afternoon', m.night && '🌙 Night', m.sos && 'When needed'].filter(Boolean).join('   ');

export default function MedicineRow({ number, medicine: m, canStop, onStop }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const stopped = Boolean(m.stopped_on);

  function confirm() {
    if (reason.trim().length < 3) { Alert.alert('Reason needed', 'Choose or write why this medicine should stop.'); return; }
    Alert.alert(`Stop ${m.name}?`, 'The patient is told in chat and reminders end. The prescription is kept.', [
      { text: 'Keep medicine' },
      {
        text: 'Stop it', style: 'destructive', onPress: async () => {
          setBusy(true);
          try { await onStop(reason.trim()); setOpen(false); }
          catch (e) { Alert.alert('Not stopped', e.message); }
          finally { setBusy(false); }
        },
      },
    ]);
  }

  return (
    <View style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border }}>
      <Text style={[ui.text, { fontWeight: '700' }, stopped && { textDecorationLine: 'line-through', color: COLORS.slate500 }]}>
        {number}. {m.name} {m.dosage}
      </Text>
      <Text style={ui.muted}>{timing(m)}</Text>
      <Text style={ui.muted}>{m.duration_days} days{m.instructions ? ` · ${m.instructions}` : ''}</Text>
      {stopped ? (
        <View style={{ marginTop: 6, padding: 10, borderRadius: 10, backgroundColor: bg('#FEF2F2') }}>
          <Text style={{ color: COLORS.red600, fontWeight: '700' }}>⛔ Stopped on {m.stopped_on}</Text>
          <Text style={ui.text}>{m.stop_reason}</Text>
        </View>
      ) : null}
      {canStop && !stopped ? (
        open ? (
          <View style={{ marginTop: 10, gap: 8 }}>
            <View style={ui.row}>{REASONS.map((r) => <Chip key={r} label={r} active={reason === r} onPress={() => setReason(r)} />)}</View>
            <Field label="Reason (the patient will see this)" value={reason} onChangeText={setReason} maxLength={300} />
            <Button title="Stop this medicine" icon="stop-circle" danger busy={busy} onPress={confirm} />
            <Button title="Close" outline onPress={() => setOpen(false)} />
          </View>
        ) : (
          <TouchableOpacity onPress={() => setOpen(true)} style={{ paddingVertical: 8 }}>
            <Text style={{ color: COLORS.red600, fontWeight: '700', fontSize: 15 }}>Stop this medicine</Text>
          </TouchableOpacity>
        )
      ) : null}
    </View>
  );
}
