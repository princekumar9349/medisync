/**
 * ScanImage — a saved prescription photo.
 * The photo is private, so it is loaded with the signed-in user's token.
 * Tap to see it full screen.
 */
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Modal, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { API_BASE, getToken } from '../services/api';
import { Text } from './Text';
import { COLORS } from '../theme';

export default function ScanImage({ id, style }) {
  const [token, setToken] = useState(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [full, setFull] = useState(false);

  useEffect(function () {
    var alive = true;
    getToken().then(function (t) { if (alive) { setToken(t); setReady(true); } });
    return function () { alive = false; };
  }, []);

  if (failed) {
    return (
      <View style={[sty.box, style]}>
        <Ionicons name="image-outline" size={22} color={COLORS.slate400} />
        <Text style={sty.note}>Photo not available</Text>
      </View>
    );
  }
  if (!ready) {
    return <View style={[sty.box, style]}><ActivityIndicator color={COLORS.brand500} /></View>;
  }

  var source = {
    uri: API_BASE + '/scan/images/' + encodeURIComponent(id),
    headers: token ? { Authorization: 'Bearer ' + token } : {},
  };

  return (
    <>
      <TouchableOpacity activeOpacity={0.9} onPress={function () { setFull(true); }} accessibilityRole="imagebutton" accessibilityLabel="Open prescription photo">
        <Image source={source} style={[sty.img, style]} resizeMode="contain" onError={function () { setFailed(true); }} />
      </TouchableOpacity>
      <Modal visible={full} transparent animationType="fade" onRequestClose={function () { setFull(false); }}>
        <View style={sty.modal}>
          <Image source={source} style={sty.fullImg} resizeMode="contain" />
          <TouchableOpacity style={sty.close} onPress={function () { setFull(false); }} accessibilityRole="button" accessibilityLabel="Close photo">
            <Ionicons name="close" size={28} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </Modal>
    </>
  );
}

const sty = StyleSheet.create({
  img: { width: '100%', height: 220, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.05)' },
  box: { width: '100%', height: 120, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: 'rgba(0,0,0,0.05)' },
  note: { fontSize: 12, color: COLORS.slate500 },
  modal: { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', justifyContent: 'center' },
  fullImg: { width: '100%', height: '90%' },
  close: { position: 'absolute', top: 48, right: 20, padding: 8 },
});
