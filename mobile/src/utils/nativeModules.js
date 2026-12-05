/**
 * Loaders for native modules that Expo Go does not ship.
 *
 * Merely requiring Firebase inside Expo Go raises an "Uncaught Error" red screen,
 * even when the require is wrapped in try/catch, so it must not be evaluated at all.
 * These throw a normal error instead, which callers already handle.
 */
import Constants, { ExecutionEnvironment } from 'expo-constants';

export const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

function assertNativeBuild(name) {
  if (isExpoGo) throw new Error(`${name} needs a development build (not available in Expo Go)`);
}

export function requireMessaging() {
  assertNativeBuild('Firebase Messaging');
  return require('@react-native-firebase/messaging');
}

export function requireNotifee() {
  assertNativeBuild('Notifee');
  return require('@notifee/react-native');
}

/** On-device speech recognition for the wake word; null when this build lacks it. */
export function loadSpeechRecognition() {
  if (isExpoGo) return null;
  try {
    return require('expo-speech-recognition').ExpoSpeechRecognitionModule;
  } catch {
    return null;
  }
}
