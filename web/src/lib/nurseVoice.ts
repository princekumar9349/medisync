'use client';

import { apiVoiceSpeak } from './api';

let currentAudio: HTMLAudioElement | null = null;
let currentTurn = 0;

export function stopNurseSpeech(): void {
  currentTurn += 1;
  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.currentTime = 0;
    } catch {
      // ignore
    }
    currentAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export async function speakAsNurse(text: string): Promise<boolean> {
  const cleaned = text.trim();
  if (!cleaned || typeof window === 'undefined') return false;

  stopNurseSpeech();
  const turn = currentTurn;

  try {
    const res = await Promise.race([
      apiVoiceSpeak(cleaned),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('TTS timeout')), 12000)),
    ]);

    if (turn !== currentTurn) return false;
    if (res?.audio_base64) {
      const audio = new Audio(`data:audio/wav;base64,${res.audio_base64}`);
      currentAudio = audio;
      await new Promise<void>((resolve, reject) => {
        audio.onended = () => resolve();
        audio.onerror = () => reject(new Error('Audio playback error'));
        audio.play().catch(reject);
      });
      if (currentAudio === audio) currentAudio = null;
      return turn === currentTurn;
    }
  } catch {
    // Fallback to browser Web Speech Synthesis
  }

  if (turn !== currentTurn) return false;

  if ('speechSynthesis' in window) {
    return new Promise<boolean>((resolve) => {
      try {
        const utter = new SpeechSynthesisUtterance(cleaned);
        utter.lang = /[\u0900-\u097f]/.test(cleaned) ? 'hi-IN' : 'en-IN';
        utter.rate = 0.95;
        utter.pitch = 1.04;
        utter.onend = () => resolve(turn === currentTurn);
        utter.onerror = () => resolve(false);
        window.speechSynthesis.speak(utter);
      } catch {
        resolve(false);
      }
    });
  }

  return false;
}
