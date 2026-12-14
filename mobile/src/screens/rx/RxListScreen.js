import React, { useCallback, useState } from 'react';
import { TouchableOpacity, ActivityIndicator, View } from 'react-native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { rxList } from '../../services/rxApi';
import { Screen, Card, Button, ui } from './RxUI';
import { COLORS } from '../../theme';
import { Text } from '../../components/Text';

export default function RxListScreen() {
  const navigation = useNavigation();
  const { patientId, patientName } = useRoute().params || {};
  const isDoctor = useAuth().user?.role === 'doctor';
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setError('');
    rxList(patientId)
      .then((d) => setItems(d.prescriptions))
      .catch((e) => { setError(e.message); setItems([]); });
  }, [patientId]);

  useFocusEffect(load);

  return (
    <Screen title={patientName ? `Prescriptions · ${patientName}` : 'Prescriptions'}>
      {isDoctor && patientId ? (
        <Button title="Write new prescription" icon="add" onPress={() => navigation.navigate('RxCompose', { patientId, patientName })} />
      ) : null}
      {items === null ? <ActivityIndicator color={COLORS.brand600} /> : null}
      {error ? <Card><Text style={ui.text}>{error}</Text><Button title="Retry" outline onPress={load} /></Card> : null}
      {items?.length === 0 && !error ? <Card><Text style={ui.muted}>No digital prescriptions yet.</Text></Card> : null}
      {items?.map((rx) => (
        <TouchableOpacity key={rx.id} onPress={() => navigation.navigate('RxView', { rxId: rx.id })}>
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={ui.cardTitle}>{rx.rx_number}</Text>
              {rx.status === 'cancelled' ? <Text style={{ color: COLORS.red600, fontWeight: '700', fontSize: 12 }}>CANCELLED</Text> : null}
            </View>
            <Text style={ui.text}>{rx.diagnosis}</Text>
            <Text style={ui.muted}>Dr. {rx.doctor?.name} · {rx.issued_on} · {rx.medicines.length} medicine(s)</Text>
          </Card>
        </TouchableOpacity>
      ))}
    </Screen>
  );
}
