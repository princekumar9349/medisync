import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { loadSpeechRecognition } from './nativeModules';
import { isWakeWord } from './wakeMatch';

const recognizer = loadSpeechRecognition();

export const wakeWordAvailable = recognizer !== null;

const PROBLEMS = {
  'not-allowed': 'Allow Microphone and Speech permission for MediSync in your phone settings.',
  'service-not-allowed': 'This phone has no speech service. Update the Google app and try again.',
  'language-not-supported': 'This phone cannot recognise speech yet. Update the Google app.',
  network: 'Voice needs internet to hear "Medi".',
  'audio-capture': 'The microphone is busy or unavailable.',
};

/**
 * Listens for the wake word while `active` is true and the app is on screen.
 * Returns what it is doing, so the screen can show it:
 *   { listening, heard, problem }
 * Recognition stops as soon as the word is heard so the recorder can use the mic.
 */
export function useWakeWord(active, onWake) {
  const onWakeRef = useRef(onWake);
  onWakeRef.current = onWake;
  const [state, setState] = useState({ listening: false, heard: '', problem: '' });

  useEffect(() => {
    if (!active || !recognizer) {
      setState((s) => (s.listening || s.problem ? { ...s, listening: false, problem: '' } : s));
      return undefined;
    }

    let stopped = false;
    let restartTimer = null;

    async function listen() {
      if (stopped || AppState.currentState !== 'active') return;
      try {
        if (!recognizer.isRecognitionAvailable()) {
          setState((s) => ({ ...s, listening: false, problem: PROBLEMS['service-not-allowed'] }));
          return;
        }
        const permission = await recognizer.requestPermissionsAsync();
        if (stopped) return;
        if (!permission.granted) {
          setState((s) => ({ ...s, listening: false, problem: PROBLEMS['not-allowed'] }));
          return;
        }
        recognizer.start({
          lang: 'en-IN',
          interimResults: true,
          continuous: true,
          maxAlternatives: 3,
          contextualStrings: ['Medi', 'Hey Medi', 'Okay Medi'],
        });
      } catch (e) {
        console.warn('[WakeWord] could not start:', e?.message);
        setState((s) => ({ ...s, listening: false, problem: 'Could not start listening.' }));
      }
    }

    function scheduleRestart(delay) {
      clearTimeout(restartTimer);
      if (!stopped) restartTimer = setTimeout(listen, delay);
    }

    const subscriptions = [
      recognizer.addListener('start', () => setState((s) => ({ ...s, listening: true, problem: '' }))),
      recognizer.addListener('result', (event) => {
        if (stopped) return;
        // Check every alternative the recogniser offers, not only the first
        const heard = (event.results || []).map((r) => r.transcript).join(' | ');
        if (heard) setState((s) => ({ ...s, heard: heard.split(' | ')[0].slice(-60) }));
        if (!isWakeWord(heard)) return;
        stopped = true;
        recognizer.abort();
        setState((s) => ({ ...s, listening: false }));
        onWakeRef.current();
      }),
      // The system ends sessions after silence; start a new one.
      recognizer.addListener('end', () => {
        setState((s) => ({ ...s, listening: false }));
        scheduleRestart(400);
      }),
      recognizer.addListener('error', (event) => {
        if (event.error === 'aborted') return;           // our own abort
        if (event.error === 'no-speech') { scheduleRestart(300); return; }
        const problem = PROBLEMS[event.error];
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed' || event.error === 'language-not-supported') {
          stopped = true;                                // retrying cannot help
        } else {
          scheduleRestart(2500);
        }
        setState((s) => ({ ...s, listening: false, problem: problem || `Voice error: ${event.error}` }));
      }),
      AppState.addEventListener('change', (next) => {
        if (next === 'active') scheduleRestart(300);
        else recognizer.abort();
      }),
    ];

    listen();

    return () => {
      stopped = true;
      clearTimeout(restartTimer);
      subscriptions.forEach((s) => s.remove());
      recognizer.abort();
    };
  }, [active]);

  return state;
}
