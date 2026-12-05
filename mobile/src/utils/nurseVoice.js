/**
 * The nurse's voice. Plays natural speech from the backend, and falls back to
 * the phone's own voice (tuned softer) when that is unavailable or too slow.
 */
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import * as Speech from 'expo-speech';
import { apiPost } from '../services/api';

const WAIT_FOR_NATURAL_VOICE_MS = 12000;

let turn = 0;          // each new utterance cancels the previous one
let player = null;
let settle = null;

function release() {
  if (player) {
    try { player.remove(); } catch { /* already released */ }
    player = null;
  }
  settle?.(false);
  settle = null;
}

export function stopNurse() {
  turn += 1;
  Speech.stop();
  release();
}

async function fetchSpeech(text) {
  const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('voice timeout')), WAIT_FOR_NATURAL_VOICE_MS));
  const data = await Promise.race([apiPost('/voice-ai/speak', { text }), timeout]);
  const file = new File(Paths.cache, 'nurse-reply.wav');
  if (!file.exists) file.create();
  file.write(data.audio_base64, { encoding: 'base64' });
  return file.uri;
}

function playFile(uri) {
  return new Promise((resolve) => {
    settle = resolve;
    player = createAudioPlayer(uri);
    player.addListener('playbackStatusUpdate', (status) => {
      if (status.didJustFinish) {
        settle = null;
        resolve(true);
        release();
      }
    });
    player.play();
  });
}

async function speakWithPhone(text) {
  const language = /[ऀ-ॿ]/.test(text) ? 'hi-IN' : 'en-IN';
  let voice;
  try {
    const voices = (await Speech.getAvailableVoicesAsync()).filter((v) => v.language?.replace('_', '-') === language);
    voice = (voices.find((v) => v.quality === 'Enhanced') || voices[0])?.identifier;
  } catch { /* use the default voice */ }
  return new Promise((resolve) => {
    Speech.speak(text, {
      language, voice, rate: 0.92, pitch: 1.08,
      onDone: () => resolve(true), onStopped: () => resolve(false), onError: () => resolve(true),
    });
  });
}

/** Resolves true when she finished speaking, false if interrupted. */
export async function speakAsNurse(text) {
  stopNurse();
  const mine = turn;
  try { await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }); } catch { /* keep current mode */ }
  let uri = null;
  try {
    uri = await fetchSpeech(text);
  } catch (e) {
    console.warn('[Nurse] using the phone voice:', e.message);
  }
  if (mine !== turn) return false;
  try {
    if (uri) return await playFile(uri);
  } catch (e) {
    console.warn('[Nurse] playback failed:', e.message);
  }
  return mine === turn ? speakWithPhone(text) : false;
}
