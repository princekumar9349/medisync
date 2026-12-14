'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  AudioLines,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { apiVoiceAsk, apiVoiceProcess } from '@/lib/api';
import { speakAsNurse, stopNurseSpeech } from '@/lib/nurseVoice';
import { isWakeWord } from '@/lib/wakeMatch';
import { useToast } from '@/context/ToastContext';

interface Turn {
  user: string;
  assistant: string;
  action?: string;
}

const SCREEN_MAP: Record<string, string> = {
  home: '/patient',
  history: '/patient',
  pillbox: '/patient/pillbox',
  medicines: '/patient/pillbox',
  scan: '/patient/scan',
  scanner: '/patient/scan',
  ocr: '/patient/scan',
  chat: '/patient/chat',
  profile: '/patient/profile',
  settings: '/patient/profile',
  analytics: '/patient/analytics',
  notifications: '/patient/notifications',
  symptoms: '/patient/symptoms',
  emergency: '/patient/emergency',
  prescriptions: '/patient/prescriptions',
  calling_settings: '/patient/profile?tab=calling',
  caretaker_settings: '/patient/profile?tab=caretaker',
  privacy: '/patient/profile?tab=privacy',
};

const QUICK_PROMPTS = [
  'What is my next medicine?',
  'Open my pillbox',
  'Show my adherence',
  'Meri aaj ki medicines dikhao',
];

export function VoiceAssistant() {
  const router = useRouter();
  // Chat screens have their Send button in the bottom corner, so sit above it there
  const onChatScreen = ['/patient/chat', '/patient/emergency'].includes(usePathname());
  const { showToast } = useToast();

  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<'idle' | 'recording' | 'processing' | 'speaking'>('idle');
  const [textInput, setTextInput] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [muted, setMuted] = useState(false);
  const [wakeEnabled, setWakeEnabled] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const turnsRef = useRef<Turn[]>([]);

  useEffect(() => {
    turnsRef.current = turns;
  }, [turns]);

  useEffect(() => {
    return () => {
      stopNurseSpeech();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    if (!wakeEnabled || typeof window === 'undefined') return undefined;
    const SR =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SR) {
      Promise.resolve().then(() => {
        showToast('Wake word requires Chrome or Edge browser support.', 'warning');
        setWakeEnabled(false);
      });
      return undefined;
    }

    let stopped = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rec = new (SR as any)();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-IN';

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rec.onresult = (event: any) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i]?.[0]?.transcript || '';
        if (isWakeWord(transcript)) {
          setOpen(true);
          showToast('Nurse Asha is listening…', 'info');
          break;
        }
      }
    };
    rec.onend = () => {
      if (!stopped) {
        setTimeout(() => {
          try {
            rec.start();
          } catch {
            // ignore restart failure
          }
        }, 500);
      }
    };

    try {
      rec.start();
    } catch {
      // ignore
    }

    return () => {
      stopped = true;
      try {
        rec.stop();
      } catch {
        // ignore
      }
    };
  }, [wakeEnabled, showToast]);

  const executeAction = async (
    res: {
      action: string;
      screen?: string | null;
      slot?: number | null;
      payload?: Record<string, unknown> | null;
      response: string;
      transcript?: string;
    },
    userText: string,
  ) => {
    const reply = res.response || 'Done.';
    setTurns((prev) => [...prev.slice(-5), { user: res.transcript || userText, assistant: reply, action: res.action }]);

    if (!muted && reply) {
      setStatus('speaking');
      await speakAsNurse(reply);
    }
    setStatus('idle');

    const act = res.action;
    if (act === 'emergency_alert' || act === 'sos_mode') {
      router.push('/patient/emergency');
      return;
    }
    if (act === 'open_chat' || act === 'send_chat_message') {
      const msg = typeof res.payload?.message === 'string' ? res.payload.message : '';
      router.push(msg ? `/patient/chat?tab=doctor&prefill=${encodeURIComponent(msg)}` : '/patient/chat');
      return;
    }
    if (act === 'show_medicines' || act === 'next_medicine' || act === 'missed_medicines') {
      router.push('/patient/pillbox');
      return;
    }
    if (act === 'show_adherence' || act === 'show_analytics') {
      router.push('/patient/analytics');
      return;
    }
    if (act === 'show_symptoms' || act === 'add_symptom') {
      router.push('/patient/symptoms');
      return;
    }
    if (act === 'navigate_screen' && res.screen) {
      const target = SCREEN_MAP[res.screen.toLowerCase()];
      if (target) router.push(target);
    }
    if (act === 'open_slot' && res.slot) {
      showToast(`Smart Pillbox Slot ${res.slot} trigger noted`, 'info');
    }
  };

  const askByText = async (question: string) => {
    const trimmed = question.trim();
    if (!trimmed || status === 'processing') return;
    setTextInput('');
    setStatus('processing');
    try {
      const history = turnsRef.current.slice(-4).map((t) => ({ user: t.user, assistant: t.assistant }));
      const res = await apiVoiceAsk(trimmed, history);
      await executeAction(res, trimmed);
    } catch (err) {
      setStatus('idle');
      showToast(err instanceof Error ? err.message : 'Nurse Asha is unavailable right now.', 'error');
    }
  };

  const startRecording = async () => {
    if (status === 'recording') {
      recorderRef.current?.stop();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      showToast('Microphone recording is not supported in this browser.', 'warning');
      return;
    }

    stopNurseSpeech();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 400) {
          setStatus('idle');
          return;
        }
        setStatus('processing');
        try {
          const history = turnsRef.current.slice(-4).map((t) => ({ user: t.user, assistant: t.assistant }));
          const res = await apiVoiceProcess(blob, history);
          await executeAction(res, res.transcript || 'Voice command');
        } catch (err) {
          setStatus('idle');
          showToast(err instanceof Error ? err.message : 'Voice processing failed.', 'error');
        }
      };

      recorder.start();
      setStatus('recording');
    } catch {
      setStatus('idle');
      showToast('Microphone permission denied.', 'warning');
    }
  };

  return (
    <div className={`fixed right-5 z-40 ${onChatScreen && !open ? 'bottom-28' : 'bottom-5'}`}>
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="glass-surface-strong flex items-center gap-2.5 rounded-full px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:border-teal-500/50"
          aria-label="Open Nurse Asha Voice Assistant"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-teal-500 text-white">
            <AudioLines className="h-4 w-4" />
          </span>
          <span className="hidden sm:inline">Nurse Asha</span>
          {wakeEnabled && <span className="h-2 w-2 rounded-full bg-emerald-600" title="Wake word active" />}
        </button>
      ) : (
        <div className="glass-surface-strong flex w-[calc(100vw-2.5rem)] max-w-sm flex-col overflow-hidden rounded-2xl animate-fade-in">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-200 bg-violet-100/60 px-4 py-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-500 text-white">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-800">Nurse Asha</h3>
                <p className="text-xs text-slate-500">
                  {status === 'recording'
                    ? 'Listening… click stop to send'
                    : status === 'processing'
                      ? 'Thinking…'
                      : status === 'speaking'
                        ? 'Speaking…'
                        : 'Voice & Navigation'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setWakeEnabled((w) => !w)}
                className={`rounded-lg px-2 py-1 text-xs font-medium transition-colors ${
                  wakeEnabled
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'text-slate-500 hover:bg-slate-100'
                }`}
                title="Listen for 'Medi' wake word"
              >
                {wakeEnabled ? 'Wake On' : 'Wake Off'}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!muted) stopNurseSpeech();
                  setMuted((m) => !m);
                }}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label={muted ? 'Unmute voice replies' : 'Mute voice replies'}
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopNurseSpeech();
                  setOpen(false);
                }}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Close voice assistant"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Conversation */}
          <div className="max-h-64 space-y-3 overflow-y-auto p-4 text-sm">
            {turns.length === 0 ? (
              <div className="space-y-3">
                <p className="text-xs leading-relaxed text-slate-500">
                  Ask about your schedule in English, Hindi, or Hinglish, or choose a prompt:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => askByText(q)}
                      className="rounded-full border border-sky-200 bg-teal-100/80 px-3 py-1 text-xs font-medium text-slate-800 transition-colors hover:bg-teal-100"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              turns.map((t, i) => (
                <div key={i} className="space-y-2">
                  <div className="flex justify-end">
                    <span className="max-w-[85%] rounded-2xl rounded-tr-sm bg-teal-500 px-3.5 py-2 text-xs font-medium text-white">
                      {t.user}
                    </span>
                  </div>
                  <div className="flex justify-start">
                    <span className="max-w-[85%] rounded-2xl rounded-tl-sm border border-slate-200 bg-card px-3.5 py-2 text-xs leading-relaxed text-slate-800">
                      {t.assistant}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Controls */}
          <div className="flex items-center gap-2 border-t border-slate-200 bg-slate-50/90 p-3">
            <button
              type="button"
              onClick={startRecording}
              disabled={status === 'processing'}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                status === 'recording'
                  ? 'bg-rose-600 text-white'
                  : 'bg-teal-100 text-teal-700 hover:bg-teal-200'
              }`}
              aria-label={status === 'recording' ? 'Stop recording' : 'Start voice command'}
            >
              {status === 'recording' ? (
                <Square className="h-4 w-4 fill-current" />
              ) : status === 'processing' ? (
                <MicOff className="h-4 w-4 opacity-50" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </button>

            <form
              className="flex flex-1 items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                askByText(textInput);
              }}
            >
              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="Ask Nurse Asha…"
                className="h-10 w-full rounded-xl border border-slate-200 bg-card px-3.5 text-xs text-slate-800 placeholder:text-slate-500 focus:border-teal-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!textInput.trim() || status === 'processing'}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-500 text-white transition-colors hover:bg-teal-600 disabled:opacity-45"
                aria-label="Send message to Nurse Asha"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
