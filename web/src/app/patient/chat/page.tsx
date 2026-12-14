'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  Bot,
  FileText,
  Mic,
  RefreshCw,
  Send,
  ShieldCheck,
  Square,
  Stethoscope,
  Volume2,
} from 'lucide-react';
import {
  apiChat,
  apiChatAudio,
  apiGetDoctorMessages,
  apiGetMyDoctors,
  apiGetPrescriptions,
  apiSendDoctorMessage,
} from '@/lib/api';
import { parseAIResponse } from '@/lib/parseAIResponse';
import { chatTime } from '@/lib/chatTime';
import { useLiveThread } from '@/context/RealtimeContext';
import { useToast } from '@/context/ToastContext';
import type { ChatMessage, PrescriptionMedicine } from '@/types';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { GlassCard } from '@/components/ui/GlassCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

interface AIMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  prescription_id?: string;
}

const QUICK_EN = [
  'What are my medicines today?',
  'Any side effects I should watch for?',
  'Can I take my dose after meals?',
];
const QUICK_HI = [
  'आज मेरी कौन सी दवाइयाँ हैं?',
  'मुझे कौन से साइड इफेक्ट्स का ध्यान रखना चाहिए?',
  'क्या मैं खाने के बाद दवाई ले सकता हूँ?',
];

function renderBoldText(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={i} className="font-bold">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    ),
  );
}

function ChatPageInner() {
  const searchParams = useSearchParams();
  const { showToast } = useToast();

  const initialTab = searchParams.get('tab') === 'doctor' ? 'doctor' : 'ai';
  const prefill = searchParams.get('prefill') || '';

  const [tabOverride, setTabOverride] = useState<'ai' | 'doctor' | null>(null);
  const tab: 'ai' | 'doctor' = tabOverride ?? initialTab;
  const setTab = setTabOverride;
  const [aiLang, setAiLang] = useState<'en' | 'hi'>('en');
  const [medContext, setMedContext] = useState<PrescriptionMedicine[]>([]);

  const [aiMsgs, setAiMsgs] = useState<AIMessage[]>([
    {
      id: 'welcome',
      sender: 'ai',
      text: 'Hello! I am your MediSync AI health assistant. Ask me about your medications, timings, or precautions.',
    },
  ]);
  const [aiInput, setAiInput] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [recordingAudio, setRecordingAudio] = useState(false);

  const [docMsgs, setDocMsgs] = useState<ChatMessage[]>([]);
  const [docLoading, setDocLoading] = useState(true);
  const [docError, setDocError] = useState<string | null>(null);
  const [docInput, setDocInput] = useState(prefill);
  const [docSending, setDocSending] = useState(false);
  const [hasDoctor, setHasDoctor] = useState(true);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const msgSeqRef = useRef(1);

  useEffect(() => {
    if (prefill) {
      Promise.resolve().then(() => setDocInput(prefill));
    }
  }, [prefill]);

  useEffect(() => {
    apiGetPrescriptions(1, 0)
      .then((res) => {
        const meds = res.prescriptions?.[0]?.medicines || [];
        setMedContext(meds);
      })
      .catch(() => {});
  }, []);

  const fetchDoctorMsgs = useCallback(async () => {
    try {
      const res = await apiGetDoctorMessages(50, 0);
      setDocError(null);
      setDocMsgs(res.messages || []);
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Unable to load doctor messages.');
    } finally {
      setDocLoading(false);
    }
  }, []);

  // Loading the thread marks it as read, so only do it while the doctor tab is open
  useEffect(() => {
    if (tab !== 'doctor') return undefined;
    void Promise.resolve().then(() => fetchDoctorMsgs());
    apiGetMyDoctors()
      .then((res) => setHasDoctor(res.doctors.length > 0))
      .catch(() => {});
    const timer = setInterval(() => void fetchDoctorMsgs(), 60000);
    return () => clearInterval(timer);
  }, [tab, fetchDoctorMsgs]);

  useLiveThread(tab === 'doctor' ? 'me' : null, fetchDoctorMsgs);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [aiMsgs, docMsgs, tab]);

  const speakText = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.replace(/\*\*/g, ''));
    utter.lang = /[\u0900-\u097f]/.test(text) || aiLang === 'hi' ? 'hi-IN' : 'en-IN';
    window.speechSynthesis.speak(utter);
  };

  const sendAI = async (question: string) => {
    const trimmed = question.trim();
    if (!trimmed || aiBusy) return;
    setAiInput('');
    const seq = (msgSeqRef.current += 1);
    const userMsg: AIMessage = { id: `u-${seq}`, sender: 'user', text: trimmed };
    setAiMsgs((p) => [...p, userMsg]);
    setAiBusy(true);

    try {
      const res = await apiChat(
        trimmed,
        aiLang,
        medContext.length > 0 ? { medicines: medContext } : {},
      );
      const replyText = parseAIResponse(res);
      const rxId =
        res && typeof res === 'object' && 'prescription_id' in res
          ? String((res as { prescription_id?: string }).prescription_id || '')
          : undefined;
      const aiSeq = (msgSeqRef.current += 1);
      setAiMsgs((p) => [
        ...p,
        { id: `ai-${aiSeq}`, sender: 'ai', text: replyText, prescription_id: rxId || undefined },
      ]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'AI request failed.', 'error');
    } finally {
      setAiBusy(false);
    }
  };

  const toggleVoiceRecord = async () => {
    if (recordingAudio) {
      recorderRef.current?.stop();
      setRecordingAudio(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      showToast('Voice recording is not supported in this browser.', 'warning');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunksRef.current = [];
      const rec = new MediaRecorder(stream);
      recorderRef.current = rec;
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
        if (blob.size < 400) return;
        setAiMsgs((p) => [...p, { id: `vu-${Date.now()}`, sender: 'user', text: '🎤 Voice question' }]);
        setAiBusy(true);
        try {
          const res = await apiChatAudio(blob, aiLang);
          setAiMsgs((p) => [
            ...p,
            { id: `vai-${Date.now()}`, sender: 'ai', text: parseAIResponse(res) },
          ]);
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Voice question failed.', 'error');
        } finally {
          setAiBusy(false);
        }
      };
      rec.start();
      setRecordingAudio(true);
    } catch {
      showToast('Microphone permission denied.', 'warning');
    }
  };

  const sendDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = docInput.trim();
    if (!trimmed || docSending) return;
    setDocInput('');
    setDocSending(true);
    try {
      const res = await apiSendDoctorMessage(trimmed);
      if (res.messages) setDocMsgs(res.messages);
      else await fetchDoctorMsgs();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to send message.', 'error');
      setDocInput(trimmed);
    } finally {
      setDocSending(false);
    }
  };

  return (
    <RequireRole allowedRoles={['patient']}>
      <AppShell
        title="AI Assistant & Doctor Chat"
        subtitle="Ask MediSync AI or message your connected doctor in real time"
        actions={
          tab === 'doctor' ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={fetchDoctorMsgs}
              icon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Refresh Thread
            </Button>
          ) : undefined
        }
      >
        <div className="space-y-4">
          {/* Tab Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="glass-surface-subtle inline-flex rounded-2xl p-1">
              <button
                type="button"
                onClick={() => setTab('ai')}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
                  tab === 'ai' ? 'bg-teal-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Bot className="h-4 w-4" />
                AI Assistant
              </button>
              <button
                type="button"
                onClick={() => setTab('doctor')}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
                  tab === 'doctor'
                    ? 'bg-sky-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Stethoscope className="h-4 w-4" />
                Doctor Chat
              </button>
            </div>

            {tab === 'ai' ? (
              <div className="flex items-center gap-1.5 rounded-2xl bg-card/75 p-1">
                {(['en', 'hi'] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setAiLang(l)}
                    className={`rounded-xl px-3 py-1 text-xs font-bold transition ${
                      aiLang === l ? 'bg-violet-600 text-white' : 'text-slate-600'
                    }`}
                  >
                    {l === 'en' ? 'English' : 'हिंदी'}
                  </button>
                ))}
              </div>
            ) : (
              <Badge tone="emerald">
                <ShieldCheck className="h-3.5 w-3.5" />
                End-to-end Secure · Doctor Network
              </Badge>
            )}
          </div>

          {/* Chat Container */}
          <GlassCard variant="strong" padding="none" className="flex h-[calc(100vh-15rem)] min-h-[480px] flex-col overflow-hidden">
            {/* Messages */}
            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {tab === 'ai' ? (
                <>
                  {aiMsgs.map((m) => (
                    <div
                      key={m.id}
                      className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                          m.sender === 'user'
                            ? 'rounded-tr-sm bg-teal-600 text-white'
                            : 'glass-surface-subtle rounded-tl-sm text-slate-800'
                        }`}
                      >
                        <p className="whitespace-pre-line">{renderBoldText(m.text)}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          {m.sender === 'ai' && (
                            <button
                              type="button"
                              onClick={() => speakText(m.text)}
                              className="inline-flex items-center gap-1 rounded-full bg-card/80 px-2.5 py-0.5 text-xs font-semibold text-slate-600 hover:text-teal-700"
                            >
                              <Volume2 className="h-3 w-3" />
                              Listen
                            </button>
                          )}
                          {m.prescription_id && (
                            <Link
                              href={`/patient/prescriptions/${encodeURIComponent(m.prescription_id)}`}
                              className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                            >
                              <FileText className="h-3 w-3" />
                              View Prescription
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                  {aiBusy && (
                    <div className="flex justify-start">
                      <div className="glass-surface-subtle rounded-2xl px-4 py-2.5 text-xs font-medium text-slate-500">
                        MediSync AI is thinking…
                      </div>
                    </div>
                  )}
                  {aiMsgs.length <= 1 && (
                    <div className="flex flex-wrap gap-2 pt-2">
                      {(aiLang === 'hi' ? QUICK_HI : QUICK_EN).map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => sendAI(chip)}
                          className="rounded-full border border-teal-200 bg-teal-50/80 px-3.5 py-1.5 text-xs font-semibold text-teal-800 transition hover:bg-teal-100"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              ) : docLoading ? (
                <p className="py-10 text-center text-sm text-slate-400">Loading messages…</p>
              ) : docError ? (
                <div className="py-10 text-center">
                  <p className="text-sm font-medium text-rose-600">{docError}</p>
                  <Button variant="secondary" size="sm" className="mt-3" onClick={fetchDoctorMsgs}>
                    Retry
                  </Button>
                </div>
              ) : docMsgs.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  No messages with your doctor yet. Send your first message below.
                </p>
              ) : (
                docMsgs.map((m, idx) => {
                  const isUser = m.sender === 'user';
                  const isSystem = m.sender === 'system';
                  const isAlert = m.type === 'alert';

                  if (isSystem) {
                    return (
                      <div key={m.id || idx} className="flex justify-center">
                        <div className="max-w-lg rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-2 text-center text-xs font-medium text-amber-900">
                          {m.message}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={m.id || idx}
                      className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm ${
                          isAlert
                            ? 'border border-rose-200 bg-rose-50/95 text-rose-900'
                            : isUser
                              ? 'rounded-tr-sm bg-sky-600 text-white'
                              : 'glass-surface-subtle rounded-tl-sm text-slate-800'
                        }`}
                      >
                        {isAlert && (
                          <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-rose-700">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            <span>Medical Alert</span>
                          </div>
                        )}
                        <p className="whitespace-pre-line break-words">{m.message}</p>
                        <div className="mt-1.5 flex items-center justify-between gap-3">
                          <span
                            className={`text-xs ${
                              isUser ? 'text-sky-100' : 'text-slate-400'
                            }`}
                          >
                            {chatTime(m.timestamp)}
                          </span>
                          {m.prescription_id && (
                            <Link
                              href={`/patient/prescriptions/${encodeURIComponent(m.prescription_id)}`}
                              className="inline-flex items-center gap-1 rounded-full bg-card/90 px-2.5 py-0.5 text-xs font-semibold text-teal-800"
                            >
                              <FileText className="h-3 w-3" />
                              View Rx
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {/* Composer */}
            {tab === 'ai' ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendAI(aiInput);
                }}
                className="flex items-center gap-2 border-t border-slate-200/70 bg-card/75 p-3.5"
              >
                <button
                  type="button"
                  onClick={toggleVoiceRecord}
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition ${
                    recordingAudio
                      ? 'bg-rose-600 text-white ring-2 ring-rose-300'
                      : 'bg-teal-50 text-teal-700 hover:bg-teal-100'
                  }`}
                  aria-label={recordingAudio ? 'Stop voice recording' : 'Record voice question'}
                >
                  {recordingAudio ? <Square className="h-4 w-4 fill-current" /> : <Mic className="h-4 w-4" />}
                </button>
                <input
                  type="text"
                  value={aiInput}
                  onChange={(e) => setAiInput(e.target.value)}
                  placeholder={aiLang === 'hi' ? 'अपनी दवाई के बारे में पूछें…' : 'Ask about your medicines, timings, or precautions…'}
                  className="h-11 flex-1 rounded-2xl border border-slate-200/80 bg-card px-4 text-sm text-slate-800 focus:border-teal-500 focus:outline-none"
                />
                <Button type="submit" disabled={!aiInput.trim() || aiBusy} icon={<Send className="h-4 w-4" />}>
                  Send
                </Button>
              </form>
            ) : (
              <>
              {!hasDoctor && (
                <p className="border-t border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
                  You have no connected doctor yet, so nobody will receive a message.{' '}
                  <Link href="/patient/doctor" className="font-semibold underline">
                    Connect your doctor
                  </Link>
                </p>
              )}
              <form
                onSubmit={sendDoctor}
                className="flex items-center gap-2 border-t border-slate-200/70 bg-card/75 p-3.5"
              >
                <input
                  type="text"
                  value={docInput}
                  onChange={(e) => setDocInput(e.target.value)}
                  placeholder="Write a message to your doctor…"
                  maxLength={2000}
                  className="h-11 flex-1 rounded-2xl border border-slate-200/80 bg-card px-4 text-sm text-slate-800 focus:border-sky-600 focus:outline-none"
                />
                <Button
                  type="submit"
                  variant="blue"
                  loading={docSending}
                  disabled={!docInput.trim() || !hasDoctor}
                  icon={<Send className="h-4 w-4" />}
                >
                  Send
                </Button>
              </form>
              </>
            )}
          </GlassCard>
        </div>
      </AppShell>
    </RequireRole>
  );
}

export default function PatientChatPage() {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <ChatPageInner />
    </Suspense>
  );
}
