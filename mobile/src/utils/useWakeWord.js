import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { loadSpeechRecognition } from './nativeModules';

const recognizer = loadSpeechRecognition();

export const wakeWordAvailable = recognizer !== null;

// "medi", "hey medi" and common mis-hearings. Whole words only, so "medicine" does not wake it.
export const WAKE_PATTERN = /(^|\s)(medi|meddy|medhi|maddy|मेडी|मेदी)(?=$|[\s,.!?])/i;

/**
 * Listens for the wake word while `active` is true and the app is on screen.
 * Recognition is stopped as soon as the word is heard so the recorder can use the mic.
 */
export function useWakeWord(active, onWake) {
  const onWakeRef = useRef(onWake);
  onWakeRef.current = onWake;

  useEffect(() => {
    if (!active || !recognizer) return undefined;

    let stopped = false;
    let restartTimer = null;

    async function listen() {
      if (stopped || AppState.currentState !== 'active') return;
      try {
        const permission = await recognizer.requestPermissionsAsync();
        if (!permission.granted || stopped) return;
        recognizer.start({
          lang: 'en-IN',
          interimResults: true,
          continuous: true,
          contextualStrings: ['Medi', 'Hey Medi'],
        });
      } catch (e) {
        console.warn('[WakeWord] could not start:', e?.message);
      }
    }

    function scheduleRestart(delay) {
      clearTimeout(restartTimer);
      if (!stopped) restartTimer = setTimeout(listen, delay);
    }

    const subscriptions = [
      recognizer.addListener('result', (event) => {
        const heard = event.results?.[0]?.transcript || '';
        if (stopped || !WAKE_PATTERN.test(heard)) return;
        stopped = true;
        recognizer.abort();
        onWakeRef.current();
      }),
      // The system ends sessions after silence; start a new one.
      recognizer.addListener('end', () => scheduleRestart(500)),
      recognizer.addListener('error', (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') stopped = true;
        else scheduleRestart(2000);
      }),
      AppState.addEventListener('change', (state) => {
        if (state === 'active') scheduleRestart(300);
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
}
