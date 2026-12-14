'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Clock,
  FileText,
  Pill,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { apiGetEmergencyStatus, apiGetPillboxSlots } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import type { EmergencyRecord, PillboxEntry, PillboxResponse } from '@/types';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { GlassCard } from '@/components/ui/GlassCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { DashboardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';

type TabFilter = 'all' | 'missed' | 'upcoming';

const STATUS_BADGE: Record<string, { label: string; tone: 'emerald' | 'rose' | 'amber' | 'mint' | 'blue' | 'slate' }> = {
  taken: { label: 'Taken', tone: 'emerald' },
  missed: { label: 'Missed', tone: 'rose' },
  late: { label: 'Late', tone: 'amber' },
  active: { label: 'Due Now', tone: 'mint' },
  upcoming: { label: 'Upcoming', tone: 'blue' },
  skipped: { label: 'Skipped', tone: 'slate' },
  pending: { label: 'Pending', tone: 'amber' },
};

export default function CaretakerDashboardPage() {
  const { user, caretakerCtx } = useAuth();
  const [pillbox, setPillbox] = useState<PillboxResponse | null>(null);
  const [emergency, setEmergency] = useState<{ has_active: boolean; emergency?: EmergencyRecord | null } | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabFilter>('all');

  const fetchDashboard = useCallback(async () => {
    try {
      const [pbRes, emRes] = await Promise.allSettled([
        apiGetPillboxSlots(),
        apiGetEmergencyStatus(),
      ]);
      if (pbRes.status === 'fulfilled') setPillbox(pbRes.value);
      if (emRes.status === 'fulfilled') setEmergency(emRes.value);
    } finally {
      setLoading(false);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    await fetchDashboard();
  }, [fetchDashboard]);

  useEffect(() => {
    void fetchDashboard();
    const timer = setInterval(() => void fetchDashboard(), 60000);
    return () => clearInterval(timer);
  }, [fetchDashboard]);

  const allMeds = useMemo<PillboxEntry[]>(() => {
    if (!pillbox?.slots) return [];
    return [
      ...(pillbox.slots.morning || []),
      ...(pillbox.slots.afternoon || []),
      ...(pillbox.slots.night || []),
    ];
  }, [pillbox]);

  const missedMeds = useMemo(() => allMeds.filter((m) => m.status === 'missed'), [allMeds]);
  const upcomingMeds = useMemo(
    () => allMeds.filter((m) => ['upcoming', 'active', 'late'].includes(m.status)),
    [allMeds],
  );
  const nextMed = upcomingMeds[0];

  const takenCount = pillbox?.summary?.taken ?? allMeds.filter((m) => m.status === 'taken').length;
  const totalCount = pillbox?.summary?.total ?? allMeds.length;
  const score = totalCount > 0 ? Math.round((takenCount / totalCount) * 100) : 100;

  const filteredMeds = tab === 'missed' ? missedMeds : tab === 'upcoming' ? upcomingMeds : allMeds;
  const patientName = caretakerCtx?.patient_name || user?.patient_name || 'Patient';
  const patientId = caretakerCtx?.linked_patient_id || user?.linked_patient_id || user?.patient_id || '';
  const sinceTime = caretakerCtx?.logged_at
    ? new Date(caretakerCtx.logged_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null;

  return (
    <RequireRole allowedRoles={['caretaker']}>
      <AppShell
        title={`${patientName} — Monitoring`}
        subtitle={`ID: ${patientId}${sinceTime ? ` · Active since ${sinceTime}` : ''}`}
        actions={
          <Button variant="secondary" size="sm" onClick={load} icon={<RefreshCw className="h-3.5 w-3.5" />}>
            Refresh
          </Button>
        }
      >
        {loading ? (
          <DashboardSkeleton />
        ) : (
          <div className="space-y-6">
            {/* Emergency Banner */}
            {emergency?.has_active && (
              <GlassCard variant="rose">
                <div className="flex items-center gap-3">
                  <ShieldAlert className="h-6 w-6 shrink-0 text-rose-600" />
                  <div>
                    <h2 className="text-base font-bold text-rose-900">Emergency SOS Active</h2>
                    <p className="text-sm text-rose-800">
                      {emergency.emergency?.status === 'accepted'
                        ? `Responded by Dr. ${emergency.emergency.responder_name || 'Doctor'}`
                        : 'Waiting for doctor response. Contact patient or emergency services immediately if needed.'}
                    </p>
                  </div>
                </div>
              </GlassCard>
            )}

            {/* Next Medicine + Prescriptions Strip */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <GlassCard variant="mint" className="lg:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-teal-800">
                      Next Medicine
                    </p>
                    <p className="mt-1 text-lg font-bold text-slate-800">
                      {nextMed
                        ? `${nextMed.name} — ${nextMed.timing}`
                        : allMeds.length > 0
                          ? 'All medicines taken today ✓'
                          : 'No upcoming medicines scheduled'}
                    </p>
                    {nextMed && (
                      <p className="mt-0.5 text-xs text-slate-600">
                        {nextMed.dosage} · Window: {nextMed.window_open_ist}
                      </p>
                    )}
                  </div>
                  <Link href="/caretaker/prescriptions">
                    <Button variant="secondary" size="sm" icon={<FileText className="h-4 w-4" />}>
                      View Patient Prescriptions
                    </Button>
                  </Link>
                </div>
              </GlassCard>

              <GlassCard variant="peach">
                <p className="text-xs font-semibold text-amber-800">
                  Today&apos;s Adherence
                </p>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-3xl font-bold text-slate-800">{score}%</span>
                  <Badge tone={score >= 80 ? 'emerald' : score >= 50 ? 'amber' : 'rose'}>
                    {score >= 80 ? 'Stable' : score >= 50 ? 'Needs Attention' : 'High Risk'}
                  </Badge>
                </div>
                <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-amber-100">
                  <div
                    className="h-full rounded-full bg-teal-600 transition-all"
                    style={{ width: `${score}%` }}
                  />
                </div>
              </GlassCard>
            </div>

            {/* 4 Stat Chips */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <GlassCard padding="sm" variant="mint">
                <p className="text-xs font-medium text-slate-500">Taken</p>
                <p className="mt-1 text-2xl font-bold text-emerald-700">{takenCount}</p>
              </GlassCard>
              <GlassCard padding="sm" variant="rose">
                <p className="text-xs font-medium text-slate-500">Missed</p>
                <p className="mt-1 text-2xl font-bold text-rose-700">{missedMeds.length}</p>
              </GlassCard>
              <GlassCard padding="sm" variant="blue">
                <p className="text-xs font-medium text-slate-500">Upcoming</p>
                <p className="mt-1 text-2xl font-bold text-sky-700">{upcomingMeds.length}</p>
              </GlassCard>
              <GlassCard padding="sm">
                <p className="text-xs font-medium text-slate-500">Total Today</p>
                <p className="mt-1 text-2xl font-bold text-slate-800">{totalCount}</p>
              </GlassCard>
            </div>

            {missedMeds.length > 0 && (
              <div className="flex items-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-xs font-semibold text-rose-800">
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>
                  {missedMeds.length} medicine(s) missed today:{' '}
                  {missedMeds.map((m) => m.name).join(', ')}
                </span>
              </div>
            )}

            {/* Schedule Tabs */}
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'all', label: `All Today (${allMeds.length})` },
                    { id: 'missed', label: `Missed (${missedMeds.length})` },
                    { id: 'upcoming', label: `Upcoming (${upcomingMeds.length})` },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`rounded-full px-4 py-2 text-xs font-bold transition ${
                      tab === t.id
                        ? 'bg-teal-600 text-white shadow-xs'
                        : 'glass-surface-subtle text-slate-600 hover:bg-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {filteredMeds.length === 0 ? (
                <EmptyState
                  icon={<Pill className="h-6 w-6" />}
                  title="Nothing in this view"
                  description={
                    tab === 'missed'
                      ? 'No missed doses today.'
                      : 'No medicines match the selected filter.'
                  }
                  compact
                />
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {filteredMeds.map((med, i) => {
                    const st = STATUS_BADGE[med.status] || STATUS_BADGE.pending;
                    return (
                      <GlassCard key={`${med.med_id}-${med.timing}-${i}`} padding="sm">
                        <div className="flex items-start justify-between gap-2">
                          <Badge tone={st.tone}>{st.label}</Badge>
                          {med.is_critical && <Badge tone="rose">Critical</Badge>}
                        </div>
                        <h3 className="mt-3 text-base font-bold text-slate-800">{med.name}</h3>
                        <p className="text-xs text-slate-500">{med.dosage || 'Standard dose'}</p>
                        <div className="mt-3 flex items-center gap-1.5 text-xs font-medium text-slate-600">
                          <Clock className="h-3.5 w-3.5 text-teal-600" />
                          <span className="capitalize">{med.timing}</span>
                          <span>· {med.window_open_ist}</span>
                        </div>
                      </GlassCard>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </AppShell>
    </RequireRole>
  );
}
