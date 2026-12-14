import React, { useEffect, useState } from 'react';
import { TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { rxGetMedicines, rxSaveMedicines } from '../../services/rxApi';
import { Screen, Card, Button, ui } from './RxUI';
import MedicineFields, { toForm, toPayload, medicineProblem } from './MedicineFields';
import { COLORS } from '../../theme';
import { Text } from '../../components/Text';

export default function RxMedicinesScreen() {
  const navigation = useNavigation();
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    rxGetMedicines().then((d) => setList(d.medicines.map(toForm))).catch((e) => setError(e.message));
  }, []);

  const change = (key, patch) => setList((l) => l.map((m) => (m.key === key ? { ...m, ...patch } : m)));

  async function save() {
    const problem = list.map(medicineProblem).find(Boolean);
    if (problem) { Alert.alert('Check the list', problem); return; }
    setBusy(true);
    try {
      await rxSaveMedicines(list.map(toPayload));
      navigation.goBack();
    } catch (e) {
      Alert.alert('Not saved', e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title="My medicines">
      {error ? <Card><Text style={ui.text}>{error}</Text></Card> : null}
      {!list && !error ? <ActivityIndicator color={COLORS.brand600} /> : null}
      {list?.map((m, i) => (
        <Card key={m.key} title={`Medicine ${i + 1}`}>
          <MedicineFields medicine={m} onChange={(patch) => change(m.key, patch)} />
          <TouchableOpacity onPress={() => setList((l) => l.filter((x) => x.key !== m.key))}>
            <Text style={{ color: COLORS.red600, fontWeight: '600' }}>Remove</Text>
          </TouchableOpacity>
        </Card>
      ))}
      {list ? (
        <>
          <Button title="Add medicine" icon="add" outline onPress={() => setList((l) => [...l, toForm()])} />
          <Button title="Save list" icon="save" busy={busy} onPress={save} />
        </>
      ) : null}
    </Screen>
  );
}
