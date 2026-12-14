/**
 * Live chat events: one WebSocket per signed-in doctor or patient,
 * an unread counter, and an in-app notification banner.
 */
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, TouchableOpacity, Vibration, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from './AuthContext';
import { API_BASE, apiGet } from '../services/api';
import { bg, fg } from '../palette';
import { Text } from '../components/Text';

const RealtimeContext = createContext({ unread: 0, subscribe: () => () => {}, setOpenThread: () => {}, refreshUnread: () => {} });
const SOCKET_URL = `${API_BASE.replace(/^http/, 'ws')}/ws/events`;

export function RealtimeProvider({ navigationRef, children }) {
  const { isLoggedIn, user } = useAuth();
  const role = user?.role;
  const enabled = isLoggedIn && role !== 'caretaker';
  const [unread, setUnread] = useState(0);
  const [banner, setBanner] = useState(null);
  const listeners = useRef(new Set());
  const openThread = useRef(null);     // chat currently on screen: patient id, or 'me'
  const roleRef = useRef(role);
  roleRef.current = role;
  const insets = useSafeAreaInsets();

  const refreshUnread = useCallback(() => {
    apiGet('/chat-unread').then((d) => setUnread(d.unread || 0)).catch(() => {});
  }, []);

  const subscribe = useCallback((listener) => {
    listeners.current.add(listener);
    return () => listeners.current.delete(listener);
  }, []);

  const setOpenThread = useCallback((id) => {
    openThread.current = id;
    if (id) setBanner(null);
  }, []);

  useEffect(() => {
    if (!enabled) { setUnread(0); setBanner(null); return undefined; }
    let socket = null;
    let retry = null;
    let ping = null;
    let delay = 1000;
    let stopped = false;

    const emit = (event) => listeners.current.forEach((l) => l(event));

    function onEvent(event) {
      if (event.type === 'ready') {
        delay = 1000;
        refreshUnread();
        emit({ type: 'resync' });      // pick up anything missed while offline
        return;
      }
      if (event.type !== 'chat') return;
      emit(event);
      const mine = (roleRef.current === 'doctor') === (event.from === 'doctor');
      const visible = openThread.current === (roleRef.current === 'doctor' ? event.patient_id : 'me');
      if (!mine && !visible) {
        setBanner(event);
        Vibration.vibrate(event.urgent ? [0, 300, 150, 300] : 150);
      }
      setTimeout(refreshUnread, visible ? 1200 : 0);
    }

    async function connect() {
      clearTimeout(retry);
      if (stopped || AppState.currentState !== 'active') return;
      const token = await AsyncStorage.getItem('medisync_token');
      if (!token || stopped) return;
      const ws = new WebSocket(SOCKET_URL);
      socket = ws;
      ws.onopen = () => {
        ws.send(JSON.stringify({ token }));
        clearInterval(ping);
        ping = setInterval(() => { if (ws.readyState === 1) ws.send('ping'); }, 25000);
      };
      ws.onmessage = (message) => {
        try { onEvent(JSON.parse(message.data)); } catch { /* ignore malformed frames */ }
      };
      ws.onclose = () => {
        if (socket !== ws || stopped) return;
        clearInterval(ping);
        retry = setTimeout(connect, delay);
        delay = Math.min(delay * 2, 30000);
      };
    }

    function disconnect() {
      clearTimeout(retry);
      clearInterval(ping);
      const ws = socket;
      socket = null;
      ws?.close();
    }

    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') { delay = 1000; disconnect(); connect(); } else if (state === 'background') disconnect();
    });
    connect();

    return () => { stopped = true; appState.remove(); disconnect(); };
  }, [enabled, user?.email, refreshUnread]);

  useEffect(() => {
    if (!banner) return undefined;
    const timer = setTimeout(() => setBanner(null), banner.urgent ? 10000 : 5000);
    return () => clearTimeout(timer);
  }, [banner]);

  function openBanner() {
    const event = banner;
    setBanner(null);
    const nav = navigationRef?.current;
    if (!nav) return;
    if (role === 'doctor') nav.navigate('DoctorPatientChat', { patientId: event.patient_id, patientName: event.patient_name });
    else nav.navigate('PatientTabs', { screen: 'Chat', params: { tab: 'doctor', at: Date.now() } });
  }

  return (
    <RealtimeContext.Provider value={{ unread, subscribe, setOpenThread, refreshUnread }}>
      {children}
      {banner ? (
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={openBanner}
          accessibilityRole="alert"
          style={{
            position: 'absolute', top: insets.top + 8, left: 12, right: 12, zIndex: 10000, elevation: 20,
            flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14, borderRadius: 16,
            backgroundColor: banner.urgent ? bg('#B91C1C') : bg('#0F172A'),
          }}
        >
          <Ionicons name={banner.urgent ? 'warning' : 'chatbubble-ellipses'} size={22} color={fg('#fff')} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: fg('#fff'), fontWeight: '800' }} numberOfLines={1}>{banner.title}</Text>
            <Text style={{ color: fg('#E2E8F0') }} numberOfLines={2}>{banner.preview}</Text>
          </View>
        </TouchableOpacity>
      ) : null}
    </RealtimeContext.Provider>
  );
}

export const useRealtime = () => useContext(RealtimeContext);

/**
 * For a chat screen: reload on new messages for `threadId` ('me' for a patient)
 * and suppress the banner while that chat is on screen.
 */
export function useLiveThread(threadId, reload) {
  const { subscribe, setOpenThread, refreshUnread } = useRealtime();
  const reloadRef = useRef(reload);
  reloadRef.current = reload;

  useFocusEffect(useCallback(() => {
    setOpenThread(threadId);
    reloadRef.current();
    const unsubscribe = subscribe((event) => {
      if (event.type === 'resync' || threadId === 'me' || event.patient_id === threadId) reloadRef.current();
    });
    const timer = setTimeout(refreshUnread, 1500);
    return () => { clearTimeout(timer); unsubscribe(); setOpenThread(null); };
  }, [threadId, subscribe, setOpenThread, refreshUnread]));
}
