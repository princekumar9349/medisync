'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  HeartPulse,
  PhoneCall,
  Send,
  ShieldAlert,
  Stethoscope,
  X,
} from 'lucide-react';
import {
  ACTIVE_EMERGENCY_KEY,
  DISMISSED_EMERGENCY_KEY,
  apiGetDoctorMessages,
  apiGetEmergencyStatus,
  apiSendDoctorMessage,
  apiTriggerEmergency,
} from '@/lib/api';
import { useLiveThread } from '@/context/RealtimeContext';
import { useToast } from '@/context/ToastContext';
import type { ChatMessage, EmergencyRecord } from '@/types';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { GlassCard } from '@/components/ui/GlassCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

const RELIEF_TIPS = [
  'Stay calm and sit or lie down in a comfortable, safe position.',
  'Loosen tight clothing around your neck and chest.',
  'Take slow, steady breaths — inhale for 4 seconds, exhale for 6 seconds.',
  'Keep your phone nearby so your doctor or caregiver can reach you.',
  'Do not take additional medication without speaking to your doctor.',
  'If symptoms include chest pain or difficulty breathing, call 112 immediately.',
];

export default function EmergencyPage() {
  const { showToast, confirm } = useToast();

  const [phase, setPhase] = useState<'sos' | 'waiting' | 'chat'>('sos');
  const [emergency, setEmergency] = useState<EmergencyRecord | null>(null);
  const [note, setNote] = useState('');
  const [countdown, setCountdown] = useState(60);
  const [tipIndex, setTipIndex] = useState(0);
  const [triggering, setTriggering] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [sending, setSending] = useState(false);

  const loadMessages = useCallback(async () => {
    try {
      const res = await apiGetDoctorMessages(30, 0);
      setMessages(res.messages || []);
    } catch {
      // ignore
    }
  }, []);

  const checkStatus = useCallback(async () => {
    try {
      const res = await apiGetEmergencyStatus();
      if (
        res.has_active &&
        res.emergency &&
        res.emergency.status !== 'resolved' &&
        res.emergency.status !== 'cancelled'
      ) {
        const eid = res.emergency.id || res.emergency.emergency_id || '';
        const dismissedId = window.localStorage.getItem(DISMISSED_EMERGENCY_KEY);
        if (dismissedId && eid && dismissedId === eid) {
          setEmergency(null);
          window.localStorage.removeItem(ACTIVE_EMERGENCY_KEY);
          setPhase('sos');
          return;
        }
        setEmergency(res.emergency);
        window.localStorage.setItem(ACTIVE_EMERGENCY_KEY, JSON.stringify(res.emergency));
        if (res.emergency.status === 'accepted') {
          setPhase('chat');
          loadMessages();
        } else {
          setPhase('waiting');
        }
      } else {
        setEmergency(null);
        window.localStorage.removeItem(ACTIVE_EMERGENCY_KEY);
        window.localStorage.removeItem(DISMISSED_EMERGENCY_KEY);
        setPhase('sos');
      }
    } catch {
      // ignore
    }
  }, [loadMessages]);

  useEffect(() => {
    void Promise.resolve().then(() => checkStatus());
  }, [checkStatus]);

  useEffect(() => {
    if (phase !== 'waiting') return undefined;
    const pollTimer = setInterval(checkStatus, 5000);
    const countTimer = setInterval(() => {
      setCountdown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    const tipTimer = setInterval(() => {
      setTipIndex((i) => (i + 1) % RELIEF_TIPS.length);
    }, 4000);
    return () => {
      clearInterval(pollTimer);
      clearInterval(countTimer);
      clearInterval(tipTimer);
    };
  }, [phase, checkStatus]);

  useLiveThread(phase === 'chat' ? 'me' : null, loadMessages);

  const handleTriggerSOS = async () => {
    setTriggering(true);
    try {
      window.localStorage.removeItem(DISMISSED_EMERGENCY_KEY);
      const res = await apiTriggerEmergency(
        note.trim() || 'Emergency SOS triggered by patient',
        'Web app emergency console',
      );
      if (res.emergency) {
        setEmergency(res.emergency);
        window.localStorage.setItem(ACTIVE_EMERGENCY_KEY, JSON.stringify(res.emergency));
        setPhase(res.emergency.status === 'accepted' ? 'chat' : 'waiting');
        setCountdown(60);
        showToast(res.message || 'Emergency SOS alert sent!', 'warning');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to send SOS. Call 112 immediately.', 'error');
    } finally {
      setTriggering(false);
    }
  };

  const handleCancelSOS = async () => {
    const ok = await confirm({
      title: 'Cancel Emergency SOS?',
      message:
        'Only cancel if you are safe or triggered SOS by mistake. If a doctor has already received the alert, it may remain in their panel until they mark it resolved.',
      confirmLabel: 'Cancel SOS',
      tone: 'warning',
    });
    if (!ok) return;

    const eid = emergency?.id || emergency?.emergency_id;
    if (eid) {
      window.localStorage.setItem(DISMISSED_EMERGENCY_KEY, eid);
    }
    window.localStorage.removeItem(ACTIVE_EMERGENCY_KEY);
    setEmergency(null);
    setCountdown(60);
    setPhase('sos');
    showToast('Emergency SOS cancelled.', 'info');
  };

  const handleEndSession = async () => {
    const ok = await confirm({
      title: 'End Emergency Session?',
      message: 'Are you feeling better and ready to close this emergency session view?',
      confirmLabel: 'End Session',
      tone: 'warning',
    });
    if (!ok) return;

    const eid = emergency?.id || emergency?.emergency_id;
    if (eid) {
      window.localStorage.setItem(DISMISSED_EMERGENCY_KEY, eid);
    }
    window.localStorage.removeItem(ACTIVE_EMERGENCY_KEY);
    setEmergency(null);
    setMessages([]);
    setPhase('sos');
    showToast('Emergency session ended.', 'info');
  };

  const handleSendEmergencyMsg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || sending) return;
    setSending(true);
    try {
      const res = await apiSendDoctorMessage(`[EMERGENCY] ${chatInput.trim()}`);
      setMessages(res.messages || []);
      setChatInput('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to send message.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <RequireRole allowedRoles={['patient']}>
      <AppShell
        title="Emergency SOS"
        subtitle="Immediate doctor alert, safety guidance, and emergency escalation"
        actions={
          <a href="tel:112">
            <Button variant="danger" size="sm" icon={<PhoneCall className="h-4 w-4" />}>
              Call 112
            </Button>
          </a>
        }
      >
        {phase === 'sos' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <GlassCard variant="rose" padding="lg" className="space-y-6 text-center lg:col-span-7">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                <ShieldAlert className="h-8 w-8" />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-rose-950">Need Immediate Help?</h2>
                <p className="mt-1 text-sm text-rose-800">
                  Triggering SOS sends a high-priority alert directly to your assigned doctor.
                </p>
              </div>

              <div className="mx-auto max-w-md text-left">
                <Input
                  label="Brief Note (Optional)"
                  placeholder="e.g. Severe dizziness after medication"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>

              <div className="flex flex-col items-center gap-3">
                <button
                  type="button"
                  onClick={handleTriggerSOS}
                  disabled={triggering}
                  className="flex h-40 w-40 flex-col items-center justify-center rounded-full border-4 border-rose-200 bg-rose-600 text-white shadow-lg transition hover:bg-rose-700 disabled:opacity-60"
                >
                  <AlertTriangle className="h-9 w-9" />
                  <span className="mt-2 text-sm font-semibold">
                    {triggering ? 'Sending…' : 'Tap for SOS'}
                  </span>
                </button>
                <a
                  href="tel:112"
                  className="text-sm font-bold text-rose-800 underline hover:text-rose-950"
                >
                  Or call 112 Emergency Services immediately
                </a>
              </div>
            </GlassCard>

            <GlassCard className="space-y-4 lg:col-span-5">
              <div className="flex items-center gap-2">
                <HeartPulse className="h-5 w-5 text-teal-600" />
                <h3 className="text-base font-bold text-slate-800">Immediate Safety Guidance</h3>
              </div>
              <div className="space-y-2.5">
                {RELIEF_TIPS.slice(0, 4).map((tip, i) => (
                  <div
                    key={i}
                    className="glass-surface-subtle rounded-2xl px-4 py-3 text-sm text-slate-700"
                  >
                    {tip}
                  </div>
                ))}
              </div>
            </GlassCard>
          </div>
        )}

        {phase === 'waiting' && (
          <div className="mx-auto max-w-2xl space-y-5">
            <GlassCard variant="rose" padding="lg" className="text-center">
              <Badge tone="rose">SOS Sent · Retry #{emergency?.retry_count ?? 0}</Badge>
              <h2 className="mt-3 text-2xl font-bold text-rose-950">
                Contacting Your Doctor…
              </h2>
              <p className="mt-1 text-sm text-rose-800">
                {countdown > 0
                  ? `Waiting for doctor acceptance (${countdown}s elapsed check)`
                  : 'No doctor has accepted yet. Please call 112 if your condition is urgent.'}
              </p>

              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <Button variant="danger" onClick={handleTriggerSOS} loading={triggering}>
                  Escalate / Retry SOS
                </Button>
                <a href="tel:112">
                  <Button variant="secondary" icon={<PhoneCall className="h-4 w-4" />}>
                    Call 112 Now
                  </Button>
                </a>
                <Button
                  variant="ghost"
                  onClick={handleCancelSOS}
                  disabled={triggering}
                  className="border border-[#E6E9F0] bg-[#FCFDFF]/80 text-[#525B6E] hover:bg-[#F0F2F8] hover:text-[#293248]"
                  icon={<X className="h-4 w-4" />}
                >
                  Cancel SOS
                </Button>
              </div>
            </GlassCard>

            <GlassCard variant="mint">
              <p className="text-xs font-semibold text-teal-800">
                Calm Relief Tip
              </p>
              <p className="mt-1.5 text-base font-semibold text-slate-800">
                {RELIEF_TIPS[tipIndex]}
              </p>
            </GlassCard>
          </div>
        )}

        {phase === 'chat' && (
          <div className="space-y-4">
            <GlassCard variant="mint">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                    <Stethoscope className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-800">
                      Dr. {emergency?.responder_name || 'Doctor'} Responded
                    </h2>
                    <p className="text-xs text-emerald-700">Online — Emergency session active</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone="emerald">Accepted</Badge>
                  <Button variant="secondary" size="sm" onClick={handleEndSession} icon={<X className="h-3.5 w-3.5" />}>
                    End Session
                  </Button>
                </div>
              </div>
            </GlassCard>

            <GlassCard variant="strong" padding="none" className="flex h-[460px] flex-col overflow-hidden">
              <div className="flex-1 space-y-3 overflow-y-auto p-5">
                {messages.map((m, i) => (
                  <div
                    key={m.id || i}
                    className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm ${
                        m.sender === 'user'
                          ? 'rounded-tr-sm bg-rose-600 text-white'
                          : 'glass-surface-subtle rounded-tl-sm text-slate-800'
                      }`}
                    >
                      {m.message}
                    </div>
                  </div>
                ))}
              </div>
              <form
                onSubmit={handleSendEmergencyMsg}
                className="flex items-center gap-2 border-t border-slate-200/70 bg-white/80 p-3.5"
              >
                <input
                  type="text"
                  maxLength={500}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Describe what is happening right now…"
                  className="h-11 flex-1 rounded-2xl border border-slate-200 bg-white px-4 text-sm focus:border-rose-500 focus:outline-none"
                />
                <Button
                  type="submit"
                  variant="danger"
                  loading={sending}
                  icon={<Send className="h-4 w-4" />}
                >
                  Send
                </Button>
              </form>
            </GlassCard>
          </div>
        )}
      </AppShell>
    </RequireRole>
  );
}
