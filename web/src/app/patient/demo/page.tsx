'use client';

import React, { useState } from 'react';
import { FlaskConical, PhoneCall, Play, Trash2 } from 'lucide-react';
import { apiInitiateVoiceCall, apiMarkDone } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { GlassCard } from '@/components/ui/GlassCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

interface TimelineItem {
  id: string;
  source: 'voice_ai' | 'iot' | 'mobile' | 'system';
  message: string;
  time: string;
}

export default function DemoScenarioPage() {
  const { user } = useAuth();
  const [demoMode, setDemoMode] = useState(true);
  const [lang, setLang] = useState<'EN' | 'HI'>('EN');
  const [busy, setBusy] = useState(false);
  const [logs, setLogs] = useState<TimelineItem[]>([]);

  const addLog = (source: TimelineItem['source'], message: string) => {
    setLogs((prev) => [
      {
        id: `${Date.now()}-${Math.random()}`,
        source,
        message,
        time: new Date().toLocaleTimeString(),
      },
      ...prev,
    ]);
  };

  const triggerReminder = () => {
    addLog('system', 'T-0 Reminder queued for Aspirin (Morning Slot).');
    setTimeout(() => {
      addLog('system', 'Notification dispatched to patient client.');
    }, 1000);
  };

  const triggerMissed = () => {
    addLog('system', 'T+10s Grace window expired — checking dose logs…');
    setTimeout(() => {
      addLog('system', 'Escalation triggered: Caregiver & AI Call ready.');
    }, 1500);
  };

  const initiateVoiceCall = async () => {
    setBusy(true);
    addLog('voice_ai', `Initiating ${lang} AI voice call via /voice-ai/initiate…`);
    try {
      const res = await apiInitiateVoiceCall({
        user_id: user?.user_id || 'demo_user_123',
        phone_number: user?.phone || '+911234567890',
        med_id: 'demo_med_001',
        medicine_name: 'Aspirin',
        slot: 'morning',
        is_critical: false,
      });
      addLog('voice_ai', `Voice AI status: ${res.status || 'initiated'}`);
    } catch (err) {
      addLog(
        'voice_ai',
        `Voice AI fallback (${err instanceof Error ? err.message : 'simulated'})`,
      );
    } finally {
      setBusy(false);
    }
  };

  const simulateConfirm = async (source: 'voice_ai' | 'iot') => {
    setBusy(true);
    try {
      const res = await apiMarkDone('demo_med_001', 'taken', 'morning', 'Simulated via Demo UI', source);
      addLog(source, `${source.toUpperCase()} confirmed: ${res.message || res.status}`);
    } catch (err) {
      addLog(source, `${source.toUpperCase()} error: ${err instanceof Error ? err.message : 'failed'}`);
    } finally {
      setBusy(false);
    }
  };

  const simulateIdempotency = async () => {
    setBusy(true);
    try {
      const r1 = await apiMarkDone('demo_med_001', 'taken', 'morning', 'Idempotency test #1', 'web');
      addLog('mobile', `Primary mark-done: ${r1.message}`);
      const r2 = await apiMarkDone('demo_med_001', 'taken', 'morning', 'Idempotency test #2', 'voice_ai');
      addLog('voice_ai', `Second source check: ${r2.duplicate ? 'Deduplicated safely' : r2.message}`);
    } catch (err) {
      addLog('system', err instanceof Error ? err.message : 'Idempotency test failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <RequireRole allowedRoles={['patient']}>
      <AppShell
        title="Presentation & Demo Tools"
        subtitle="Simulate escalation windows, AI voice calls, and multi-source idempotency"
        actions={<Badge tone="rose">DEMO</Badge>}
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-6">
            <GlassCard className="space-y-4">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-5 w-5 text-teal-600" />
                <h2 className="text-base font-bold text-slate-800">Configuration</h2>
              </div>

              <label className="glass-surface-subtle flex cursor-pointer items-center justify-between rounded-2xl px-4 py-3 text-sm">
                <span className="font-semibold text-slate-800">Demo Mode (Fast Escalation)</span>
                <input
                  type="checkbox"
                  checked={demoMode}
                  onChange={(e) => setDemoMode(e.target.checked)}
                  className="h-4 w-4 accent-teal-600"
                />
              </label>

              <div className="glass-surface-subtle flex items-center justify-between rounded-2xl px-4 py-3 text-sm">
                <span className="font-semibold text-slate-800">AI Voice Language</span>
                <div className="flex gap-1.5">
                  {(['EN', 'HI'] as const).map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => setLang(l)}
                      className={`rounded-xl px-3 py-1 text-xs font-bold ${
                        lang === l ? 'bg-teal-600 text-white' : 'bg-white text-slate-600'
                      }`}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>
            </GlassCard>

            <GlassCard className="space-y-3">
              <h2 className="text-base font-bold text-slate-800">Escalation Triggers</h2>
              <div className="flex flex-col gap-2.5">
                <Button variant="secondary" onClick={triggerReminder} icon={<Play className="h-4 w-4" />}>
                  1. Trigger Reminder (T-0)
                </Button>
                <Button variant="secondary" onClick={triggerMissed} icon={<Play className="h-4 w-4" />}>
                  2. Trigger Missed Dose (T+10s)
                </Button>
                <Button
                  loading={busy}
                  onClick={initiateVoiceCall}
                  icon={<PhoneCall className="h-4 w-4" />}
                >
                  3. Initiate AI Voice Call (T+15s)
                </Button>
              </div>
            </GlassCard>

            <GlassCard className="space-y-3">
              <h2 className="text-base font-bold text-slate-800">Adherence Sources &amp; Idempotency</h2>
              <div className="flex flex-wrap gap-2.5">
                <Button variant="lavender" size="sm" loading={busy} onClick={() => simulateConfirm('voice_ai')}>
                  Simulate AI Confirmed
                </Button>
                <Button variant="blue" size="sm" loading={busy} onClick={() => simulateConfirm('iot')}>
                  Simulate IoT Confirmed
                </Button>
                <Button variant="secondary" size="sm" loading={busy} onClick={simulateIdempotency}>
                  Test Already Taken (Idempotency)
                </Button>
              </div>
            </GlassCard>
          </div>

          <GlassCard variant="strong" className="flex flex-col lg:col-span-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-800">Live Event Timeline</h2>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setLogs([])}
                icon={<Trash2 className="h-3.5 w-3.5" />}
              >
                Clear
              </Button>
            </div>
            <div className="flex-1 space-y-2.5 overflow-y-auto max-h-[520px]">
              {logs.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">
                  Run a trigger on the left to observe live events.
                </p>
              ) : (
                logs.map((l) => (
                  <div key={l.id} className="glass-surface-subtle rounded-2xl p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <Badge
                        tone={
                          l.source === 'voice_ai'
                            ? 'lavender'
                            : l.source === 'iot'
                              ? 'blue'
                              : l.source === 'mobile'
                                ? 'emerald'
                                : 'amber'
                        }
                      >
                        {l.source.toUpperCase()}
                      </Badge>
                      <span className="text-slate-400">{l.time}</span>
                    </div>
                    <p className="mt-1.5 font-medium text-slate-700">{l.message}</p>
                  </div>
                ))
              )}
            </div>
          </GlassCard>
        </div>
      </AppShell>
    </RequireRole>
  );
}
