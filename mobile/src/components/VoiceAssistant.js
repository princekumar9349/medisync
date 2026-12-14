/**
 * VoiceAssistant.js — "Nurse Asha", the MediSync voice assistant
 * Continuous conversation mode, proper recording cleanup, conversational memory.
 */
import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Platform,
  Pressable,
  Alert,
  Modal,
  Switch,
} from 'react-native';
import {
  AudioModule, RecordingPresets,
  requestRecordingPermissionsAsync, setAudioModeAsync,
} from 'expo-audio';
import { speakAsNurse, stopNurse } from '../utils/nurseVoice';
import { apiPost } from '../services/api';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { API_BASE } from '../services/api';
import { filePart } from '../utils/filePart';
import { useKeyboardTop } from '../utils/useKeyboardVisible';
import { useWakeWord, wakeWordAvailable } from '../utils/useWakeWord';
import { useAuth } from '../context/AuthContext';
import { COLORS, FONTS, RADIUS } from '../theme';
import { bd, bg, fg } from '../palette';
import { Text } from './Text';

const SCREEN_MAP = {
  home: 'History', history: 'History', pillbox: 'Pillbox',
  medicines: 'Pillbox', scan: 'Scan', scanner: 'Scan', chat: 'Chat',
  profile: 'Profile', analytics: 'AnalyticsDashboard',
  notifications: 'NotificationCenter', symptoms: 'SymptomReport',
  ocr: 'OCRReview', prescriptions: 'RxList', settings: 'Profile', caregiver_settings: 'CaretakerSettings',
  privacy: 'DataPrivacySettings', calling_settings: 'CallingSettings',
};

const WAKE_SETTING_KEY = 'medisync_wake_word';
const WAKE_ASKED_KEY = 'medisync_wake_asked';
const SILENCE_DB = -40;          // quieter than this counts as silence
const SILENCE_MS = 1500;         // stop after this much silence
const MAX_COMMAND_MS = 8000;     // never record a command longer than this

const STATUS_CFG = {
  idle:       { label: 'Tap the mic and talk to me', color: COLORS.brand600 },
  ready:      { label: 'Tap the mic and speak',      color: fg('#8B5CF6') },
  recording:  { label: 'I am listening',             color: fg('#EF4444') },
  processing: { label: 'Let me check...',            color: fg('#F59E0B') },
  speaking:   { label: 'Asha is speaking',           color: fg('#10B981') },
  error:      { label: 'Please try again',           color: COLORS.slate500 },
};

const SUGGESTIONS = ['What medicines do I take?', 'Meri agli dawai kab hai?', 'I am not feeling well', 'Show my prescriptions'];

// Stop words to exit Prime Mode
const STOP_WORDS = ['stop', 'band karo', 'bas', 'exit', 'quit', 'bnd karo', 'ruk jao'];

// ── MODULE-LEVEL SINGLETON ────────────────────────────────────────────────────
// Persists across hot-reloads so the native recording session
// is never orphaned (fixes "Only one Recording object can be prepared").
let _gRec = null;          // the one and only AudioRecorder instance
let _gBusy = false;        // lock: prevents concurrent recorder starts

function _newRecorder() {
  const preset = RecordingPresets.HIGH_QUALITY;
  return new AudioModule.AudioRecorder({
    extension: preset.extension,
    sampleRate: preset.sampleRate,
    numberOfChannels: preset.numberOfChannels,
    bitRate: preset.bitRate,
    isMeteringEnabled: true,
    ...(Platform.OS === 'ios' ? preset.ios : preset.android),
  });
}

// Stops a recorder, frees its native resources and returns the file URI.
async function _finishRecording(rec) {
  try {
    await rec.stop();
    return rec.uri;
  } finally {
    rec.release();
    try { await setAudioModeAsync({ allowsRecording: false }); } catch (_e) { /* ignore */ }
  }
}

async function _globalUnload() {
  _gBusy = false;
  const rec = _gRec;
  _gRec = null;
  if (rec) {
    try { await _finishRecording(rec); } catch (_e) { /* ignore */ }
  }
}

export default function VoiceAssistant({ navigationRef }) {
  const [visible,       setVisible]       = useState(false);
  const [status,        setStatus]        = useState('idle');
  const [primeMode,     setPrimeMode]     = useState(false);
  const [transcript,    setTranscript]    = useState('');
  const [aiResponse,    setAiResponse]    = useState('');
  const [lastAction,    setLastAction]    = useState('');
  const [history,       setHistory]       = useState([]);
  const [recordSecs,    setRecordSecs]    = useState(0);  // recording timer

  const recordingReady = useRef(false);
  const pressStart     = useRef(0);
  const timerRef       = useRef(null);
  const primeModeRef   = useRef(false);
  const isSpeaking     = useRef(false);
  const isStarting     = useRef(false);

  const [wakeEnabled, setWakeEnabled] = useState(false);
  const isLoggedIn = useAuth().isLoggedIn;
  const autoStopRef    = useRef(null);
  const stopRef        = useRef(null);
  const insets         = useSafeAreaInsets();
  const keyboardTop    = useKeyboardTop();

  // Animations
  const pulseAnim  = useRef(new Animated.Value(1)).current;
  const pulseAnim2 = useRef(new Animated.Value(1)).current;
  const wave0 = useRef(new Animated.Value(0.3)).current;
  const wave1 = useRef(new Animated.Value(0.3)).current;
  const wave2 = useRef(new Animated.Value(0.3)).current;
  const wave3 = useRef(new Animated.Value(0.3)).current;
  const wave4 = useRef(new Animated.Value(0.3)).current;
  const waveAnims = [wave0, wave1, wave2, wave3, wave4];

  const startPulse = useCallback(() => {
    Animated.loop(Animated.sequence([
      Animated.timing(pulseAnim,  { toValue: 1.2,  duration: 500, useNativeDriver: true }),
      Animated.timing(pulseAnim,  { toValue: 1,    duration: 500, useNativeDriver: true }),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.timing(pulseAnim2, { toValue: 1.38, duration: 700, useNativeDriver: true }),
      Animated.timing(pulseAnim2, { toValue: 1,    duration: 700, useNativeDriver: true }),
    ])).start();
  }, [pulseAnim, pulseAnim2]);

  const stopPulse = useCallback(() => {
    pulseAnim.stopAnimation();
    pulseAnim2.stopAnimation();
    Animated.timing(pulseAnim,  { toValue: 1, duration: 150, useNativeDriver: true }).start();
    Animated.timing(pulseAnim2, { toValue: 1, duration: 150, useNativeDriver: true }).start();
  }, [pulseAnim, pulseAnim2]);

  const startWave = useCallback(() => {
    waveAnims.forEach(function(anim, i) {
      Animated.loop(Animated.sequence([
        Animated.delay(i * 90),
        Animated.timing(anim, { toValue: 1,   duration: 220, useNativeDriver: true }),
        Animated.timing(anim, { toValue: 0.3, duration: 220, useNativeDriver: true }),
      ])).start();
    });
  }, []);

  const stopWave = useCallback(() => {
    waveAnims.forEach(function(a) {
      a.stopAnimation();
      Animated.timing(a, { toValue: 0.3, duration: 100, useNativeDriver: true }).start();
    });
  }, []);

  async function getToken() {
    try { return await AsyncStorage.getItem('medisync_token'); }
    catch (_e) { return null; }
  }

  // ── Timer helpers ──────────────────────────────────────────────────────────
  function startTimer() {
    setRecordSecs(0);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(function() {
      setRecordSecs(function(s) { return s + 1; });
    }, 1000);
  }
  function stopTimer() {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    setRecordSecs(0);
  }

  // ── Wake word: say "Medi", then speak; recording stops on silence ──────────────
  useEffect(function() {
    AsyncStorage.getItem(WAKE_SETTING_KEY)
      .then(function(v) { setWakeEnabled(v === '1'); })
      .catch(function() {});
    return function() { clearInterval(autoStopRef.current); };
  }, []);

  function toggleWake(value) {
    setWakeEnabled(value);
    AsyncStorage.setItem(WAKE_SETTING_KEY, value ? '1' : '0').catch(function() {});
  }

  function stopOnSilence() {
    var startedAt = Date.now();
    var quietSince = null;
    clearInterval(autoStopRef.current);
    autoStopRef.current = setInterval(function() {
      if (!_gRec) { clearInterval(autoStopRef.current); return; }
      var now = Date.now();
      var level = _gRec.getStatus().metering;
      if (typeof level === 'number' && level < SILENCE_DB) quietSince = quietSince || now;
      else quietSince = null;
      var silent = quietSince && now - quietSince >= SILENCE_MS && now - startedAt > 2500;
      if (silent || now - startedAt >= MAX_COMMAND_MS) {
        clearInterval(autoStopRef.current);
        stopRef.current();
      }
    }, 200);
  }

  async function handleWake() {
    if (!(await getToken())) return;
    setVisible(true);
    setTranscript('');
    setAiResponse('');
    setLastAction('');
    setStatus('speaking');
    if (await speakAsNurse('Ji, boliye. Main sun rahi hoon.')) await listenOnce();
  }

  var wake = useWakeWord(wakeEnabled && isLoggedIn && !primeMode && (status === 'idle' || status === 'error'), handleWake);

  // First time after signing in: offer hands-free instead of hiding it in a panel
  useEffect(function() {
    if (!isLoggedIn || !wakeWordAvailable) return;
    AsyncStorage.getItem(WAKE_ASKED_KEY).then(function(asked) {
      if (asked) return;
      AsyncStorage.setItem(WAKE_ASKED_KEY, '1').catch(function() {});
      Alert.alert(
        'Talk to Asha hands-free?',
        'Say "Medi" while the app is open and Asha will listen. This uses the microphone while the app is on screen. You can turn it off any time from the mic panel.',
        [
          { text: 'Not now', style: 'cancel' },
          { text: 'Turn on', onPress: function() { toggleWake(true); } },
        ]
      );
    }).catch(function() {});
  }, [isLoggedIn]);

  // ── Start a single recording session (uses global singleton) ─────────────────
  async function startRecording() {
    if (_gBusy) return;   // already starting or recording
    if (recordingReady.current) return;
    _gBusy = true;

    // Always unload native session first
    await _globalUnload();
    _gBusy = true; // re-set after unload resets it

    try {
      var perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        _gBusy = false;
        setStatus('error');
        setAiResponse('Mic permission nahi mili.');
        return;
      }
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
        interruptionMode: 'duckOthers',
        shouldRouteThroughEarpiece: false,
      });
      var recorder = _newRecorder();
      _gRec = recorder;
      await recorder.prepareToRecordAsync();
      recorder.record();
      _gBusy = false;
      recordingReady.current = true;
      pressStart.current = Date.now();
      setStatus('recording');
      startTimer();
      startPulse();
      startWave();
    } catch (e) {
      console.error('[PrimeAI] Start error:', e && e.message ? e.message : String(e));
      _gBusy = false;
      recordingReady.current = false;
      setStatus('error');
      setAiResponse('Mic shuru nahi ho paya. Dobara try karein.');
    }
  }

  // ── Show, remember, act on and speak a reply ──────────────────────────────────
  async function handleReply(action) {
    var tx = action.transcript || '';
    var rx = action.response  || '';

    setTranscript(tx);
    setAiResponse(rx);
    setLastAction(action.action || '');

    // Nothing was heard: wait for a tap instead of looping on silence
    if (!tx && primeModeRef.current) {
      setStatus('ready');
      return;
    }

    // Check stop words
    var lowerTx = tx.toLowerCase();
    var shouldStop = STOP_WORDS.some(function(w) { return lowerTx.indexOf(w) !== -1; });
    if (shouldStop) {
      exitPrimeMode();
      return;
    }

    // Update conversational memory
    if (tx || rx) {
      setHistory(function(prev) {
        return prev.concat([{ user: tx, assistant: rx }]).slice(-6);
      });
    }

    // Execute app action
    executeAction(action);

    if (!rx) {
      if (primeModeRef.current) listenOnce(); else setStatus('idle');
      return;
    }
    setStatus('speaking');
    var finished = await speakAsNurse(rx);
    if (primeModeRef.current && finished) listenOnce();
    else if (finished) setStatus('idle');
  }

  async function askText(question) {
    if (_gBusy || recordingReady.current || status === 'processing') return;
    stopNurse();
    setTranscript(question);
    setAiResponse('');
    setStatus('processing');
    try {
      await handleReply(await apiPost('/voice-ai/ask', { text: question, history: history.slice(-4) }));
    } catch (e) {
      setStatus('error');
      setAiResponse('Sorry ji, I could not connect. Please try again.');
    }
  }

  // ── Stop and send to backend ──────────────────────────────────────────
  async function stopAndProcess() {
    clearInterval(autoStopRef.current);
    stopPulse();
    stopWave();
    stopTimer();

    if (!recordingReady.current || !_gRec) {
      setStatus(primeModeRef.current ? 'ready' : 'idle');
      return;
    }

    var elapsed = Date.now() - pressStart.current;
    recordingReady.current = false;
    var rec = _gRec;
    _gRec = null;

    if (elapsed < 700) {
      try { await _finishRecording(rec); } catch (_e) { /* ignore */ }
      setStatus(primeModeRef.current ? 'ready' : 'idle');
      setAiResponse('Thoda aur boliye ('+elapsed+'ms)...');
      return;
    }

    setStatus('processing');

    try {
      var uri = await _finishRecording(rec);
      if (!uri) {
        setStatus('error');
        setAiResponse('Audio capture nahi hua.');
        return;
      }

      var token = await getToken();
      if (!token) {
        setStatus('error');
        setAiResponse('Pehle login karein.');
        return;
      }

      var form = new FormData();
      form.append('audio', filePart(uri, 'voice.m4a', 'audio/m4a'));
      // Send last 4 exchanges as conversation history
      form.append('history', JSON.stringify(history.slice(-4)));

      var resp = await fetch(API_BASE + '/voice-ai/process', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token },
        body: form,
      });

      if (!resp.ok) {
        var errText = await resp.text();
        console.warn('[PrimeAI] Backend:', resp.status, errText);
        setStatus('error');
        setAiResponse('Backend error ' + resp.status);
        return;
      }

      var action = await resp.json();
      console.log('[PrimeAI]', action.action, '| conf:', action.confidence, '|', action.transcript);

      await handleReply(action);

    } catch (e) {
      console.error('[PrimeAI] Process error:', e && e.message ? e.message : String(e));
      setStatus('error');
      setAiResponse('Kuch galat hua. Dobara try karein.');
    }
  }

  // ── Enter Prime Mode (continuous conversation) ────────────────────────────────
  async function enterPrimeMode() {
    primeModeRef.current = true;
    setPrimeMode(true);
    setVisible(true);
    setHistory([]);
    setTranscript('');
    setAiResponse('');
    setStatus('ready');
    // Greet and start listening
    setStatus('speaking');
    if (await speakAsNurse('Namaste ji, main Asha hoon. Boliye, main sun rahi hoon.') && primeModeRef.current) listenOnce();
  }

  // ── Exit Prime Mode ─────────────────────────────────────────────
  function exitPrimeMode() {
    primeModeRef.current = false;
    setPrimeMode(false);
    setStatus('idle');
    stopTimer();
    recordingReady.current = false;
    _globalUnload();
    stopNurse();
  }

  // ── Execute action ────────────────────────────────────────────────────────────
  function executeAction(action) {
    var act = action.action;
    var nav = navigationRef && navigationRef.current;

    var opensScreen = ['navigate_screen', 'show_medicines', 'show_adherence', 'show_analytics', 'show_symptoms'];
    if (opensScreen.indexOf(act) !== -1 && action.screen && nav) {
      var screen = SCREEN_MAP[action.screen] || action.screen;
      try { setTimeout(function() { nav.navigate(screen); }, 800); } catch (_e) { /* ignore */ }
      return;
    }
    if (act === 'emergency_alert' || act === 'sos_mode') {
      try { setTimeout(function() { nav && nav.navigate('Emergency'); }, 300); } catch (_e) { /* ignore */ }
      return;
    }
    if (act === 'open_chat' || act === 'send_chat_message') {
      var msg = action.payload && action.payload.message ? action.payload.message : '';
      try { setTimeout(function() { nav && nav.navigate('Chat', { prefillMessage: msg }); }, 800); } catch (_e) { /* ignore */ }
      return;
    }
    if (act === 'open_slot' && action.slot) {
      setTimeout(function() { Alert.alert('Pillbox', 'Slot ' + action.slot + ' open ho raha hai!'); }, 500);
    }
  }

  // ── Handlers ──────────────────────────────────────────────────────────────────
  // Tap to talk; recording ends on silence, or tap again to send.
  async function listenOnce() {
    await startRecording();
    if (recordingReady.current) stopOnSilence();
  }

  async function handleTap() {
    if (recordingReady.current) { await stopAndProcess(); return; }
    if (_gBusy || status === 'processing') return;
    stopNurse();
    setVisible(true);
    setTranscript('');
    setAiResponse('');
    setLastAction('');
    await listenOnce();
  }

  stopRef.current = stopAndProcess; // the silence timer must see current state

  // ── UI vars ───────────────────────────────────────────────────────────────────
  var isRecording = status === 'recording';
  var statusInfo  = STATUS_CFG[status] || STATUS_CFG.idle;

  // Voice requests need an account, and the button covered the sign-in form
  if (!isLoggedIn) return null;

  return (
    <>
      {/* Floating button */}
      <View
        style={[sty.floatWrap, { bottom: 172 + insets.bottom }, keyboardTop !== null && { display: 'none' }]}
        pointerEvents="box-none"
      >
        {isRecording && (
          <>
            <Animated.View style={[sty.pulseOuter, { transform: [{ scale: pulseAnim2 }] }]} />
            <Animated.View style={[sty.pulseInner, { transform: [{ scale: pulseAnim  }] }]} />
          </>
        )}
        {primeMode && !isRecording && (
          <View style={sty.primeBadge}><Text style={sty.primeBadgeTxt}>PRIME</Text></View>
        )}
        {wake.listening && !isRecording ? <View style={sty.wakeDot} /> : null}
        <Pressable
          style={[sty.micBtn, isRecording && sty.micBtnRec, primeMode && !isRecording && sty.micBtnPrime]}
          onPress={primeMode ? function() { setVisible(true); } : handleTap}
          onLongPress={primeMode ? undefined : enterPrimeMode}
          delayLongPress={600}
        >
          <Ionicons
            name={primeMode ? 'radio' : (isRecording ? 'mic' : 'mic-outline')}
            size={26} color={fg('#fff')}
          />
        </Pressable>
      </View>

      {/* Voice Panel */}
      <Modal visible={visible} transparent animationType="slide"
        onRequestClose={function() { stopNurse(); setVisible(false); if (!primeMode) setStatus('idle'); }}
      >
        <Pressable style={sty.backdrop}
          onPress={function() { if (!primeMode) { stopNurse(); setVisible(false); setStatus('idle'); } }}
        >
          <Pressable style={sty.panel} onPress={function() {}}>

            {/* Header */}
            <View style={sty.row}>
              <View style={[sty.coreDot, primeMode && { backgroundColor: bg('#8B5CF6') }]} />
              <Text style={sty.panelTitle}>
                Nurse Asha {primeMode ? '· hands-free' : ''}
              </Text>
              {primeMode ? (
                <TouchableOpacity onPress={exitPrimeMode} style={sty.exitBtn}>
                  <Text style={sty.exitTxt}>EXIT</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity onPress={function() { stopNurse(); setVisible(false); setStatus('idle'); }}>
                  <Ionicons name="close-circle" size={24} color={COLORS.slate400} />
                </TouchableOpacity>
              )}
            </View>

            {/* Status badge */}
            <View style={[sty.badge, { backgroundColor: statusInfo.color + '18', borderColor: statusInfo.color + '55' }]}>
              <View style={[sty.badgeDot, { backgroundColor: statusInfo.color }]} />
              <Text style={[sty.badgeTxt, { color: statusInfo.color }]}>
                {isRecording
                  ? 'Listening  ●  0:' + (recordSecs < 10 ? '0' + recordSecs : recordSecs)
                  : statusInfo.label}
              </Text>
            </View>

            {/* Waveform */}
            <View style={sty.waveRow}>
              {waveAnims.map(function(anim, i) {
                return (
                  <Animated.View key={i} style={[sty.waveBar, {
                    transform: [{ scaleY: anim }],
                    backgroundColor: isRecording ? bg('#EF4444BB') : (primeMode ? bg('#8B5CF6AA') : statusInfo.color + '88'),
                  }]} />
                );
              })}
            </View>

            {/* Current transcript */}
            {transcript !== '' && (
              <View style={sty.transcriptBox}>
                <Text style={sty.transcriptLbl}>You said</Text>
                <Text style={sty.transcriptTxt}>"{transcript}"</Text>
              </View>
            )}

            {/* AI Response */}
            {aiResponse !== '' && (
              <View style={sty.responseBox}>
                <Text style={sty.responseLbl}>👩‍⚕️ Asha</Text>
                <Text style={sty.responseTxt}>{aiResponse}</Text>
              </View>
            )}

            <View style={sty.row}>
              <View style={{ flex: 1 }}>
                <Text style={sty.hint}>Say "Medi" to talk</Text>
                <Text style={[sty.hintSub, { textAlign: 'left' }, wake.problem ? { color: fg('#B91C1C') } : null]}>
                  {!wakeWordAvailable
                    ? 'Needs the installed MediSync app, not Expo Go'
                    : wake.problem
                      ? wake.problem
                      : !wakeEnabled
                        ? 'Turn this on, then say "Medi" while the app is open'
                        : wake.listening
                          ? '🟢 Listening for "Medi"...'
                          : 'Starting...'}
                </Text>
                {wakeEnabled && wake.heard ? <Text style={[sty.hintSub, { textAlign: 'left' }]}>I heard: "{wake.heard}"</Text> : null}
              </View>
              <Switch value={wakeWordAvailable && wakeEnabled} onValueChange={toggleWake} disabled={!wakeWordAvailable} />
            </View>

            {/* Mic area */}
            <View style={sty.micArea}>
              {primeMode ? (
                <>
                  <Text style={sty.hint}>
                    {isRecording ? '🔴 Tap to send' : status === 'speaking' ? '🟢 Speaking...' : 'Tap and speak'}
                  </Text>
                  <Pressable
                    style={[sty.bigMic, isRecording && sty.bigMicRec, !isRecording && sty.bigMicPrime]}
                    onPress={handleTap}
                  >
                    <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
                      <Ionicons name={isRecording ? 'mic' : 'radio'} size={40} color={fg('#fff')} />
                    </Animated.View>
                  </Pressable>
                  <Text style={sty.hintSub}>She listens again after each answer</Text>
                </>
              ) : (
                <>
                  <Text style={sty.hint}>{isRecording ? '🔴 Tap to send' : 'Tap and speak'}</Text>
                  <Pressable
                    style={[sty.bigMic, isRecording && sty.bigMicRec]}
                    onPress={handleTap}
                  >
                    <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
                      <Ionicons name={isRecording ? 'mic' : 'mic-outline'} size={40} color={fg('#fff')} />
                    </Animated.View>
                  </Pressable>
                  <Text style={sty.hintSub}>Hold the floating mic for hands-free chat</Text>
                </>
              )}
            </View>

            {/* Tap a question instead of speaking */}
            {!primeMode && (
              <View style={sty.quickRow}>
                {SUGGESTIONS.map(function(question) {
                  return (
                    <TouchableOpacity key={question} style={sty.quickChip} onPress={function() { askText(question); }}>
                      <Text style={sty.quickTxt}>{question}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            <Text style={sty.hintSub}>Asha is an AI assistant, not a doctor. In an emergency call 112.</Text>

          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const sty = StyleSheet.create({
  floatWrap: {
    position: 'absolute',
    right: 18,
    alignItems: 'center', justifyContent: 'center',
    zIndex: 9999,
  },
  pulseOuter: {
    position: 'absolute', width: 76, height: 76, borderRadius: 38,
    backgroundColor: bg('#EF444415'), borderWidth: 1.5, borderColor: bd('#EF444435'),
  },
  pulseInner: {
    position: 'absolute', width: 66, height: 66, borderRadius: 33,
    backgroundColor: bg('#EF444425'),
  },
  primeBadge: {
    position: 'absolute', top: -10,
    backgroundColor: bg('#8B5CF6'), borderRadius: 8,
    paddingHorizontal: 5, paddingVertical: 2,
  },
  primeBadgeTxt: { fontSize: 8, color: fg('#fff'), fontWeight: 'bold' },
  micBtn: {
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: COLORS.brand600,
    alignItems: 'center', justifyContent: 'center',
    ...Platform.select({
      android: { elevation: 8 },
      ios: { shadowColor: '#1e40af', shadowOpacity: 0.4, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
    }),
  },
  wakeDot: { position: 'absolute', top: 2, right: 2, width: 14, height: 14, borderRadius: 7, backgroundColor: bg('#22C55E'), borderWidth: 2, borderColor: bd('#fff'), zIndex: 2, elevation: 10 },
  micBtnRec:   { backgroundColor: bg('#EF4444') },
  micBtnPrime: { backgroundColor: bg('#8B5CF6') },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  panel: {
    backgroundColor: bg('#fff'),
    borderTopLeftRadius: 28, borderTopRightRadius: 28,
    paddingHorizontal: 22, paddingTop: 18, paddingBottom: 38, gap: 12,
  },
  row:       { flexDirection: 'row', alignItems: 'center', gap: 10 },
  coreDot:   { width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.brand600 },
  panelTitle:{ flex: 1, fontSize: 18, fontWeight: FONTS.bold, color: COLORS.slate800, letterSpacing: 0.2 },
  exitBtn:   { backgroundColor: bg('#EF4444'), borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  exitTxt:   { fontSize: FONTS.xs, color: fg('#fff'), fontWeight: FONTS.bold },
  badge:    { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 99, borderWidth: 1 },
  badgeDot: { width: 8, height: 8, borderRadius: 4 },
  badgeTxt: { fontSize: 15, fontWeight: FONTS.semibold },
  waveRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, height: 38 },
  waveBar: { width: 5, height: 28, borderRadius: 3 },
  historyBox: { backgroundColor: bg('#F5F3FF'), borderRadius: 12, padding: 10, gap: 6, maxHeight: 100 },
  historyItem:{ gap: 2 },
  historyUser:{ fontSize: 11, color: COLORS.slate500, fontStyle: 'italic' },
  historyAI:  { fontSize: 11, color: fg('#7C3AED'), fontStyle: 'italic' },
  transcriptBox: { backgroundColor: bg('#F8FAFC'), borderRadius: 12, padding: 12, borderWidth: 1, borderColor: COLORS.border },
  transcriptLbl: { fontSize: FONTS.xs, color: COLORS.slate400, fontWeight: FONTS.semibold, marginBottom: 2 },
  transcriptTxt: { fontSize: 16, color: COLORS.slate700, fontStyle: 'italic' },
  responseBox: { backgroundColor: COLORS.brand50, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: COLORS.brand200 },
  responseLbl: { fontSize: FONTS.xs, fontWeight: FONTS.bold, color: COLORS.brand600, flex: 1 },
  chip:        { backgroundColor: COLORS.brand600, borderRadius: 99, paddingHorizontal: 8, paddingVertical: 2 },
  chipTxt:     { fontSize: 10, color: fg('#fff'), fontWeight: FONTS.bold },
  responseTxt: { fontSize: 19, color: COLORS.slate800, lineHeight: 28, marginTop: 4 },
  micArea: { alignItems: 'center', gap: 8, paddingVertical: 4 },
  hint:    { fontSize: 16, color: COLORS.slate500, fontWeight: FONTS.medium },
  hintSub: { fontSize: FONTS.xs, color: COLORS.slate400, textAlign: 'center' },
  bigMic: {
    width: 96, height: 96, borderRadius: 48,
    backgroundColor: COLORS.brand600, alignItems: 'center', justifyContent: 'center',
    ...Platform.select({
      android: { elevation: 6 },
      ios: { shadowColor: '#1e40af', shadowOpacity: 0.4, shadowRadius: 12, shadowOffset: { width: 0, height: 5 } },
    }),
  },
  bigMicRec:   { backgroundColor: bg('#EF4444') },
  bigMicPrime: { backgroundColor: bg('#8B5CF6') },
  quickRow:  { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  quickChip: { backgroundColor: COLORS.brand50, borderWidth: 1, borderColor: COLORS.brand200, borderRadius: 99, paddingHorizontal: 16, paddingVertical: 11 },
  quickTxt:  { fontSize: 15, color: COLORS.brand700, fontWeight: '600' },
});
