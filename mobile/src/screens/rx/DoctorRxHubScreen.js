/** The doctor's prescription section: format, medicine list, write, and history. */
import React, { useCallback, useState } from 'react';
import { TouchableOpacity, View, ActivityIndicator, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { apiGetDoctorPatients, apiGet } from '../../services/api';
import { rxGetTemplate, rxList, rxGetMedicines } from '../../services/rxApi';
import RxEntry from '../../components/RxEntry';
import { Card, Field, ui } from './RxUI';
import { COLORS } from '../../theme';
import { bg } from '../../palette';
import { Text } from '../../components/Text';

export default function DoctorRxHubScreen() {
  const navigation = useNavigation();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  useFocusEffect(useCallback(() => {
    setError('');
    Promise.all([rxGetTemplate(), rxGetMedicines(), apiGetDoctorPatients(), rxList(), apiGet('/doctor/profile')])
      .then(([template, meds, patients, recent, profile]) => setData({
        template, medicines: meds.medicines, patients: patients.patients, recent: recent.prescriptions, doctorId: profile.patient_id,
      }))
      .catch((e) => setError(e.message));
  }, []));

  const matches = (data?.patients || []).filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()));
  const ready = Boolean(data?.template?.registration_number?.trim());

  return (
    <SafeAreaView style={ui.screen} edges={['top']}>
      <View style={styles.header}><Text style={ui.title}>Prescriptions</Text></View>
      <ScrollView contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
        {error ? <Card><Text style={ui.text}>{error}</Text></Card> : null}
        {!data && !error ? <ActivityIndicator color={COLORS.brand600} /> : null}
        {data ? (
          <>
            <Card title="1. Prescription format">
              <Text style={ui.muted}>
                {ready
                  ? `${data.template.clinic_name || 'No clinic name'} · Reg. ${data.template.registration_number} · ${data.template.paper_size}`
                  : 'Required before your first prescription: add your registration number and letterhead.'}
              </Text>
              <RxEntry title={ready ? 'Edit format' : 'Set up format'} route="RxTemplate" icon="color-palette" />
            </Card>

            <Card title="2. My medicines">
              <Text style={ui.muted}>
                {data.medicines.length ? `${data.medicines.length} saved. Add them to a prescription with one tap.` : 'Save the medicines you prescribe often, with their usual dose and timing.'}
              </Text>
              <RxEntry title="Manage medicine list" route="RxMedicines" icon="medkit" />
            </Card>

            <Card title="3. Write a prescription">
              <Field label="Find a patient" value={search} onChangeText={setSearch} placeholder="Patient name" />
              {matches.slice(0, 8).map((p) => (
                <TouchableOpacity key={p.id} style={styles.row} onPress={() => navigation.navigate('RxCompose', { patientId: p.id, patientName: p.name })}>
                  <Text style={ui.text}>{p.name}</Text>
                  <Text style={{ color: COLORS.brand600, fontWeight: '700' }}>Write</Text>
                </TouchableOpacity>
              ))}
              {!data.patients.length ? (
                <Text style={ui.muted}>No patients connected yet. Ask patients to open Profile → My Doctor and enter your Doctor ID: {data.doctorId}</Text>
              ) : null}
            </Card>

            <Card title="Recently issued">
              {data.recent.slice(0, 5).map((rx) => (
                <TouchableOpacity key={rx.id} style={styles.row} onPress={() => navigation.navigate('RxView', { rxId: rx.id })}>
                  <View style={{ flex: 1 }}>
                    <Text style={ui.text}>{rx.patient?.name}</Text>
                    <Text style={ui.muted}>{rx.rx_number} · {rx.issued_on}{rx.status === 'cancelled' ? ' · Cancelled' : ''}</Text>
                  </View>
                </TouchableOpacity>
              ))}
              {data.recent.length ? <RxEntry title="View all" route="RxList" /> : <Text style={ui.muted}>Nothing issued yet.</Text>}
            </Card>
            {data.doctorId ? <Text style={[ui.muted, { textAlign: 'center' }]}>Your Doctor ID: {data.doctorId}</Text> : null}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { padding: 16, backgroundColor: bg('#fff'), borderBottomWidth: 1, borderBottomColor: COLORS.border, flexDirection: 'row' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border },
});
