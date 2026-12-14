/** Upload a photo of the doctor's signature; it is printed on new prescriptions. */
import React, { useEffect, useState } from 'react';
import { Image, Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { rxGetSignature, rxSaveSignature, rxDeleteSignature } from '../../services/rxApi';
import { Card, Button, ui } from './RxUI';
import { Text } from '../../components/Text';

export default function SignatureCard() {
  const [image, setImage] = useState(null);
  const [busy, setBusy] = useState('');

  useEffect(() => { rxGetSignature().then((d) => setImage(d.image)).catch(() => {}); }, []);

  async function pick(source) {
    const camera = source === 'camera';
    const permission = camera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { Alert.alert('Permission needed', `Allow ${camera ? 'camera' : 'photo'} access in your phone settings.`); return; }
    const options = { mediaTypes: ['images'], allowsEditing: true, quality: 0.5, base64: true };
    const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    const asset = result.assets?.[0];
    if (result.canceled || !asset?.base64) return;
    setBusy(source);
    try {
      const type = asset.mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
      setImage((await rxSaveSignature(`data:${type};base64,${asset.base64}`)).image);
    } catch (e) {
      Alert.alert('Not uploaded', e.message);
    } finally {
      setBusy('');
    }
  }

  function remove() {
    Alert.alert('Remove signature?', 'Prescriptions already issued keep their signature.', [
      { text: 'Keep' },
      { text: 'Remove', style: 'destructive', onPress: () => rxDeleteSignature().then(() => setImage(null)).catch((e) => Alert.alert('Not removed', e.message)) },
    ]);
  }

  return (
    <Card title="Digital signature">
      {image
        ? <Image source={{ uri: image }} style={{ height: 90, marginBottom: 10, borderRadius: 12, backgroundColor: '#FFFFFF' }} resizeMode="contain" />
        : <Text style={[ui.muted, { marginBottom: 10 }]}>Sign on white paper with a dark pen, take a photo and crop closely around it.</Text>}
      <Button title={image ? 'Replace from gallery' : 'Upload from gallery'} icon="image" busy={busy === 'library'} onPress={() => pick('library')} />
      <Button title="Take a photo" icon="camera" outline busy={busy === 'camera'} onPress={() => pick('camera')} />
      {image ? <Button title="Remove signature" icon="trash" outline danger onPress={remove} /> : null}
    </Card>
  );
}
