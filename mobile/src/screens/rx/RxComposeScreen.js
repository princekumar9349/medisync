import React, { useEffect, useState } from 'react';
import { View, Alert, TouchableOpacity } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { rxIssue, rxGetMedicines } from '../../services/rxApi';
import DateField from './DateField';
import MedicineFields, { toForm, toPayload, medicineProblem } from './MedicineFields';
import { Screen, Card, Button, Field, Chip, ui } from './RxUI';
import { COLORS } from '../../theme';
import { Text } from '../../components/Text';

const VITALS = [['blood_pressure', 'BP'], ['pulse', 'Pulse'], ['temperature', 'Temp'], ['weight', 'Weight'], ['spo2', 'SpO2']];
function validate(form, medicines) {
  if (!form.diagnosis.trim()) return 'Enter the diagnosis.';
  const problem = medicines.map(medicineProblem).find(Boolean);
  if (problem) return problem;
  return null;
}

export default function RxComposeScreen() {
  const navigation = useNavigation();
  const { patientId, patientName } = useRoute().params || {};
  const [form, setForm] = useState({ diagnosis: '', complaints: '', allergies: '', tests: '', advice: '', follow_up_date: '' });
  const [vitals, setVitals] = useState({});
  const [medicines, setMedicines] = useState([toForm()]);
  const [saved, setSaved] = useState([]);

  useEffect(() => { rxGetMedicines().then((d) => setSaved(d.medicines)).catch(() => {}); }, []);

  // Fill the first empty block, otherwise append
  const addSaved = (medicine) => setMedicines((list) => [...list.filter((m) => m.name.trim()), toForm(medicine)]);
  const [busy, setBusy] = useState(false);

  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const setMed = (key, patch) => setMedicines((list) => list.map((m) => (m.key === key ? { ...m, ...patch } : m)));

  async function submit() {
    setBusy(true);
    try {
      const rx = await rxIssue({
        ...form,
        patient_id: patientId,
        follow_up_date: form.follow_up_date || null,
        vitals,
        medicines: medicines.map(toPayload),
      });
      navigation.replace('RxView', { rxId: rx.id });
    } catch (e) {
      Alert.alert('Not issued', e.message, /registration number/i.test(e.message)
        ? [{ text: 'Later' }, { text: 'Set up format', onPress: () => navigation.navigate('RxTemplate') }]
        : undefined);
    } finally {
      setBusy(false);
    }
  }

  function confirm() {
    const problem = validate(form, medicines);
    if (problem) { Alert.alert('Check the prescription', problem); return; }
    Alert.alert('Issue prescription?', `For ${patientName || 'this patient'}. Issued prescriptions cannot be edited.`, [
      { text: 'Review again' },
      { text: 'Issue', onPress: submit },
    ]);
  }

  return (
    <Screen title={`New prescription · ${patientName || ''}`}>
      <Card title="Clinical details">
        <Field label="Diagnosis *" value={form.diagnosis} onChangeText={set('diagnosis')} />
        <Field label="Complaints" value={form.complaints} onChangeText={set('complaints')} multiline />
        <Field label="Allergies" value={form.allergies} onChangeText={set('allergies')} />
        <View style={ui.row}>
          {VITALS.map(([key, label]) => (
            <Field key={key} label={label} style={{ width: '30%' }} value={vitals[key] || ''} onChangeText={(v) => setVitals((x) => ({ ...x, [key]: v }))} />
          ))}
        </View>
      </Card>

      {saved.length ? (
        <Card title="Add from my medicines">
          <View style={ui.row}>
            {saved.map((s, i) => <Chip key={`${s.name}-${i}`} label={`${s.name} ${s.dosage}`} onPress={() => addSaved(s)} />)}
          </View>
        </Card>
      ) : null}

      {medicines.map((m, i) => (
        <Card key={m.key} title={`Medicine ${i + 1}`}>
          <MedicineFields medicine={m} onChange={(patch) => setMed(m.key, patch)} />
          {medicines.length > 1 ? (
            <TouchableOpacity onPress={() => setMedicines((list) => list.filter((x) => x.key !== m.key))}>
              <Text style={{ color: COLORS.red600, fontWeight: '600' }}>Remove</Text>
            </TouchableOpacity>
          ) : null}
        </Card>
      ))}
      <Button title="Add another medicine" icon="add" outline onPress={() => setMedicines((list) => [...list, toForm()])} />

      <Card title="Plan">
        <Field label="Tests advised" value={form.tests} onChangeText={set('tests')} multiline />
        <Field label="Advice" value={form.advice} onChangeText={set('advice')} multiline />
        <DateField label="Follow-up date" value={form.follow_up_date} onChange={set('follow_up_date')} />
      </Card>

      <Button title="Issue prescription" icon="checkmark-circle" busy={busy} onPress={confirm} />
    </Screen>
  );
}
