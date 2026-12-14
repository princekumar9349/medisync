import React, { useEffect, useState } from 'react';
import { View, Alert, ActivityIndicator, TouchableOpacity, Switch } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { rxGetTemplate, rxSaveTemplate } from '../../services/rxApi';
import SignatureCard from './SignatureCard';
import { Screen, Card, Button, Field, Chip, ui } from './RxUI';
import { COLORS } from '../../theme';
import { bd } from '../../palette';
import { Text } from '../../components/Text';

const COLOURS = ['#0D9488', '#1D4ED8', '#7C3AED', '#BE123C', '#166534', '#1E293B'];

const FIELDS = [
  ['clinic_name', 'Clinic / hospital name'],
  ['clinic_address', 'Address'],
  ['clinic_phone', 'Phone'],
  ['qualification', 'Your qualification (MBBS, MD…)'],
  ['registration_number', 'Medical registration number *'],
  ['header_note', 'Line under the header (timings, etc.)'],
  ['footer_note', 'Footer note'],
];

export default function RxTemplateScreen() {
  const navigation = useNavigation();
  const [template, setTemplate] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { rxGetTemplate().then(setTemplate).catch((e) => setError(e.message)); }, []);

  const set = (key, value) => setTemplate((t) => ({ ...t, [key]: value }));

  async function save() {
    setBusy(true);
    try {
      await rxSaveTemplate(template);
      Alert.alert('Saved', 'New prescriptions will use this format.');
      navigation.goBack();
    } catch (e) {
      Alert.alert('Not saved', e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title="Prescription format">
      {!template ? (
        error ? <Card><Text style={ui.text}>{error}</Text></Card> : <ActivityIndicator color={COLORS.brand600} />
      ) : (
        <>
          <Card title="Letterhead">
            {FIELDS.map(([key, label]) => <Field key={key} label={label} value={template[key]} onChangeText={(v) => set(key, v)} />)}
          </Card>
          <Card title="Style">
            <View style={[ui.row, { marginBottom: 14 }]}>
              {COLOURS.map((c) => (
                <TouchableOpacity key={c} accessibilityLabel={`Colour ${c}`} onPress={() => set('accent_color', c)}
                  style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c, borderWidth: template.accent_color === c ? 4 : 0, borderColor: bd('#CBD5E1') }} />
              ))}
            </View>
            <View style={[ui.row, { marginBottom: 14 }]}>
              {['A4', 'A5'].map((size) => <Chip key={size} label={`${size} paper`} active={template.paper_size === size} onPress={() => set('paper_size', size)} />)}
            </View>
            <View style={[ui.row, { justifyContent: 'space-between' }]}>
              <Text style={ui.text}>Print vitals</Text>
              <Switch value={template.show_vitals} onValueChange={(v) => set('show_vitals', v)} />
            </View>
          </Card>
          <Button title="Save format" icon="save" busy={busy} onPress={save} />
          <SignatureCard />
        </>
      )}
    </Screen>
  );
}
