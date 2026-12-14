import React, { useCallback, useEffect, useState } from 'react';
import { View, Alert, ActivityIndicator } from 'react-native';
import { useRoute } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { rxGet, rxShareToChat, rxCancel, rxStopMedicine } from '../../services/rxApi';
import MedicineRow from './MedicineRow';
import { readableDate } from './DateField';
import { printRx, shareRx, downloadRx } from '../../utils/rxExport';
import { Screen, Card, Button, Field, ui } from './RxUI';
import { COLORS } from '../../theme';
import { Text } from '../../components/Text';

export default function RxViewScreen() {
  const { rxId } = useRoute().params || {};
  const role = useAuth().user?.role;
  const [rx, setRx] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [reason, setReason] = useState('');

  const load = useCallback(() => {
    rxGet(rxId).then(setRx).catch((e) => setError(e.message));
  }, [rxId]);

  useEffect(() => { load(); }, [load]);

  async function run(name, action, done) {
    setBusy(name);
    try {
      await action();
      if (done) Alert.alert('Done', done);
    } catch (e) {
      // Closing the share sheet or folder picker is not a failure
      if (!/cancel/i.test(e.message || '')) Alert.alert('Could not complete', e.message);
    } finally {
      setBusy('');
    }
  }

  if (!rx) {
    return (
      <Screen title="Prescription">
        {error ? <Card><Text style={ui.text}>{error}</Text></Card> : <ActivityIndicator color={COLORS.brand600} />}
      </Screen>
    );
  }

  const active = rx.status === 'active';

  return (
    <Screen title={rx.rx_number}>
      {!active ? (
        <Card><Text style={{ color: COLORS.red600, fontWeight: '700' }}>CANCELLED: {rx.cancel_reason}</Text></Card>
      ) : null}
      <Card title={rx.template?.clinic_name || `Dr. ${rx.doctor?.name}`}>
        <Text style={ui.muted}>Dr. {rx.doctor?.name} {rx.template?.qualification} · Reg. {rx.template?.registration_number}</Text>
        <Text style={ui.muted}>{rx.patient?.name} · {rx.issued_on}</Text>
      </Card>
      <Card title="Diagnosis">
        <Text style={ui.text}>{rx.diagnosis}</Text>
        {rx.allergies ? <Text style={ui.muted}>Allergies: {rx.allergies}</Text> : null}
      </Card>
      <Card title="Medicines">
        {rx.medicines.map((m, i) => (
          <MedicineRow
            key={`${m.name}-${i}`}
            number={i + 1}
            medicine={m}
            canStop={role === 'doctor' && active}
            onStop={async (why) => setRx(await rxStopMedicine(rx.id, i, why))}
          />
        ))}
      </Card>
      {rx.tests || rx.advice || rx.follow_up_date ? (
        <Card title="Advice">
          {rx.tests ? <Text style={ui.text}>Tests: {rx.tests}</Text> : null}
          {rx.advice ? <Text style={ui.text}>{rx.advice}</Text> : null}
          {rx.follow_up_date ? <Text style={ui.muted}>📅 Follow-up: {readableDate(rx.follow_up_date)}</Text> : null}
        </Card>
      ) : null}

      <Button title="Share (WhatsApp, email…)" icon="share-social" busy={busy === 'share'} onPress={() => run('share', () => shareRx(rx))} />
      <Button title="Download PDF" icon="download" outline busy={busy === 'download'} onPress={() => run('download', () => downloadRx(rx), 'PDF saved.')} />
      <Button title="Print" icon="print" outline busy={busy === 'print'} onPress={() => run('print', () => printRx(rx))} />
      {role !== 'caretaker' ? (
        <Button title="Send in chat" icon="chatbubble" outline busy={busy === 'chat'} onPress={() => run('chat', () => rxShareToChat(rx.id), 'Shared in chat.')} />
      ) : null}

      {role === 'doctor' && active ? (
        <Card title="Cancel the whole prescription">
          <Field label="Reason" value={reason} onChangeText={setReason} placeholder="e.g. wrong dose" />
          <Button title="Cancel prescription" danger outline busy={busy === 'cancel'}
            onPress={() => {
              if (reason.trim().length < 3) { Alert.alert('Reason needed', 'Write why you are cancelling it.'); return; }
              Alert.alert('Cancel prescription?', 'The patient will see it as cancelled. This cannot be undone.', [
                { text: 'Keep' },
                { text: 'Cancel it', style: 'destructive', onPress: () => run('cancel', async () => { await rxCancel(rx.id, reason.trim()); load(); }) },
              ]);
            }} />
        </Card>
      ) : null}
    </Screen>
  );
}
