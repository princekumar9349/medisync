/** A patient connects to a doctor; this is what enables chat and prescriptions. */
import React, { useState } from 'react';
import { Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { apiRegisterDoctor } from '../../services/api';
import { Screen, Card, Button, Field, ui } from '../rx/RxUI';
import { Text } from '../../components/Text';

export default function LinkDoctorScreen() {
  const navigation = useNavigation();
  const [doctorId, setDoctorId] = useState('');
  const [busy, setBusy] = useState(false);

  async function connect() {
    setBusy(true);
    try {
      const result = await apiRegisterDoctor(doctorId.trim().toUpperCase());
      Alert.alert('Connected', result.message);
      navigation.goBack();
    } catch (e) {
      Alert.alert('Not connected', e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title="My Doctor">
      <Card title="Connect to your doctor">
        <Text style={[ui.muted, { marginBottom: 10 }]}>
          Ask your doctor for their Doctor ID. Once connected they can see your health records, chat with you and send prescriptions.
        </Text>
        <Field label="Doctor ID" value={doctorId} onChangeText={setDoctorId} placeholder="D-123456" autoCapitalize="characters" autoCorrect={false} />
        <Button title="Connect" icon="link" busy={busy} onPress={() => (doctorId.trim() ? connect() : Alert.alert('Enter the Doctor ID'))} />
      </Card>
    </Screen>
  );
}
