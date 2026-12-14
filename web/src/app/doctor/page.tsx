'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  apiAcceptEmergency,
  apiGetActiveEmergencies,
  apiGetDoctorDashboard,
  apiGetFollowUps,
  apiResolveEmergency,
} from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { DoctorDashboardData, EmergencyRecord } from '@/types';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { GlassCard } from '@/components/ui/GlassCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { AdherenceRing } from '@/components/ui/AdherenceRing';
import { DashboardSkeleton } from '@/components/ui/Skeleton';

export default function DoctorDashboardPage() {
  const { user } = useAuth();
  const { showToast, confirm } = useToast();

  const [data, setData] = useState<DoctorDashboardData | null>(null);
  const [followups, setFollowups] = useState<
    Array<{
      id: string;
      patient_id: string;
      patient_name: string;
      note: string;
      follow_up_date: string;
      status: string;
    }>
  >([]);
  const [emergencies, setEmergencies] = useState<EmergencyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyEmId, setBusyEmId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [dashRes, fuRes, emRes] = await Promise.allSettled([
        apiGetDoctorDashboard(),
        apiGetFollowUps(),
        apiGetActiveEmergencies(),
      ]);
      setNowMs(Date.now());
      if (dashRes.status === 'fulfilled') setData(dashRes.value);
      if (fuRes.status === 'fulfilled') setFollowups(fuRes.value.followups || []);
      if (emRes.status === 'fulfilled') setEmergencies(emRes.value.emergencies || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  const handleAcceptEmergency = async (id: string) => {
    setBusyEmId(id);
    try {
      const res = await apiAcceptEmergency(id);
      showToast(res.message || 'Emergency accepted.', 'success');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not accept emergency.', 'error');
    } finally {
      setBusyEmId(null);
    }
  };

  const handleResolveEmergency = async (id: string) => {
    const ok = await confirm({
      title: 'Resolve emergency alert?',
      message: 'Mark this SOS incident as resolved once the patient is safe.',
      confirmLabel: 'Resolve',
    });
    if (!ok) return;

    setBusyEmId(id);
    try {
      await apiResolveEmergency(id, 'Resolved by doctor via web portal');
      showToast('Emergency marked as resolved.', 'success');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to resolve emergency.', 'error');
    } finally {
      setBusyEmId(null);
    }
  };

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <RequireRole allowedRoles={['doctor']}>
      <AppShell
        title={`${greeting}, Dr. ${user?.name || 'Doctor'}`}
        subtitle={`Doctor ID: ${user?.patient_id || '—'} · Assigned patient clinical summary`}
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
            {/* Active SOS Queue */}
            {emergencies.length > 0 && (
              <GlassCard variant="rose" className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="h-5 w-5 text-rose-600" />
                    <h2 className="text-base font-bold text-rose-950">
                      Active Patient Emergencies ({emergencies.length})
                    </h2>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {emergencies.map((em) => (
                    <div
                      key={em.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-white/85 p-3.5"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/doctor/patients/${encodeURIComponent(em.user_id)}`}
                            className="text-sm font-bold text-slate-900 hover:underline"
                          >
                            {em.patient_name}
                          </Link>
                          <Badge tone={em.status === 'pending' ? 'rose' : 'amber'}>
                            {em.status.toUpperCase()}
                          </Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-600">{em.note || 'SOS triggered'}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {em.status === 'pending' && (
                          <Button
                            size="sm"
                            variant="danger"
                            loading={busyEmId === em.id}
                            onClick={() => handleAcceptEmergency(em.id)}
                          >
                            Accept
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={busyEmId === em.id}
                          onClick={() => handleResolveEmergency(em.id)}
                        >
                          Resolve
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </GlassCard>
            )}

            {/* Critical Patients Notice */}
            {(data?.critical_patients || 0) > 0 && (
              <Link href="/doctor/patients?filter=critical">
                <GlassCard variant="peach" interactive className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <AlertTriangle className="h-5 w-5 text-amber-700" />
                    <span className="text-sm font-bold text-amber-950">
                      {data?.critical_patients} high-risk / critical patient(s) require attention
                    </span>
                  </div>
                  <ChevronRight className="h-5 w-5 text-amber-700" />
                </GlassCard>
              </Link>
            )}

            {/* 4 KPI Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Link href="/doctor/patients">
                <GlassCard interactive variant="blue">
                  <p className="text-xs font-semibold text-sky-800">
                    Total Patients
                  </p>
                  <p className="mt-2 text-3xl font-bold text-slate-800">
                    {data?.total_patients ?? 0}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Assigned to your panel</p>
                </GlassCard>
              </Link>

              <Link href="/doctor/patients?filter=critical">
                <GlassCard interactive variant="rose">
                  <p className="text-xs font-semibold text-rose-800">
                    Critical Risk
                  </p>
                  <p className="mt-2 text-3xl font-bold text-rose-700">
                    {data?.critical_patients ?? 0}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {data?.missed_doses_today ?? 0} missed doses today
                  </p>
                </GlassCard>
              </Link>

              <Link href="/doctor/inbox">
                <GlassCard interactive variant="lavender">
                  <p className="text-xs font-semibold text-violet-800">
                    Unread Messages
                  </p>
                  <p className="mt-2 text-3xl font-bold text-violet-700">
                    {data?.unread_messages ?? 0}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Open patient inbox</p>
                </GlassCard>
              </Link>

              <GlassCard variant="mint">
                <p className="text-xs font-semibold text-teal-800">
                  Panel Adherence
                </p>
                <p className="mt-2 text-3xl font-bold text-teal-700">
                  {Math.round(data?.weekly_adherence ?? 0)}%
                </p>
                <p className="mt-1 text-xs text-slate-500">7-day average compliance</p>
              </GlassCard>
            </div>

            {/* Panel Adherence + Quick Actions */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <GlassCard className="lg:col-span-7">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-slate-800">Panel Adherence Overview</h2>
                    <p className="text-xs text-slate-500">Aggregate 7-day compliance across panel</p>
                  </div>
                  <Link
                    href="/doctor/patients"
                    className="text-xs font-bold text-sky-700 hover:underline"
                  >
                    View all patients →
                  </Link>
                </div>

                <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row">
                  <AdherenceRing percentage={data?.weekly_adherence ?? 0} label="Panel 7d" />
                  <div className="flex-1 space-y-2.5 text-sm">
                    <div className="flex items-center justify-between rounded-2xl bg-emerald-50/70 px-4 py-2.5">
                      <span className="font-semibold text-emerald-900">Stable Tier</span>
                      <Badge tone="emerald">≥ 75%</Badge>
                    </div>
                    <div className="flex items-center justify-between rounded-2xl bg-amber-50/70 px-4 py-2.5">
                      <span className="font-semibold text-amber-900">Active Monitoring</span>
                      <Badge tone="amber">50 – 74%</Badge>
                    </div>
                    <div className="flex items-center justify-between rounded-2xl bg-rose-50/70 px-4 py-2.5">
                      <span className="font-semibold text-rose-900">Critical Attention</span>
                      <Badge tone="rose">&lt; 50%</Badge>
                    </div>
                  </div>
                </div>
              </GlassCard>

              <GlassCard variant="blue" className="lg:col-span-5">
                <h2 className="text-base font-bold text-slate-800">Clinical Quick Actions</h2>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <Link
                    href="/doctor/patients?add=1"
                    className="glass-surface-subtle flex flex-col gap-2 rounded-2xl p-3.5 transition hover:bg-white/90"
                  >
                    <UserPlus className="h-5 w-5 text-sky-700" />
                    <span className="text-sm font-bold text-slate-800">Add Patient</span>
                    <span className="text-xs text-slate-500">Search or link panel</span>
                  </Link>
                  <Link
                    href="/doctor/inbox"
                    className="glass-surface-subtle flex flex-col gap-2 rounded-2xl p-3.5 transition hover:bg-white/90"
                  >
                    <MessageSquare className="h-5 w-5 text-violet-600" />
                    <span className="text-sm font-bold text-slate-800">Messages</span>
                    <span className="text-xs text-slate-500">Live patient chat</span>
                  </Link>
                  <Link
                    href="/doctor/alerts"
                    className="glass-surface-subtle flex flex-col gap-2 rounded-2xl p-3.5 transition hover:bg-white/90"
                  >
                    <Bell className="h-5 w-5 text-amber-600" />
                    <span className="text-sm font-bold text-slate-800">Send Alert</span>
                    <span className="text-xs text-slate-500">Broadcast to panel</span>
                  </Link>
                  <Link
                    href="/doctor/prescribe"
                    className="glass-surface-subtle flex flex-col gap-2 rounded-2xl p-3.5 transition hover:bg-white/90"
                  >
                    <Users className="h-5 w-5 text-teal-600" />
                    <span className="text-sm font-bold text-slate-800">Prescribe Rx</span>
                    <span className="text-xs text-slate-500">Digital prescriptions</span>
                  </Link>
                </div>
              </GlassCard>
            </div>

            {/* Follow-ups, High-Severity Symptoms & Activity */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <GlassCard>
                <div className="mb-3 flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 text-sky-700" />
                  <h3 className="text-base font-bold text-slate-800">Upcoming Follow-ups</h3>
                </div>
                <div className="space-y-2.5">
                  {followups.length === 0 ? (
                    <p className="text-xs text-slate-400">No pending follow-ups.</p>
                  ) : (
                    followups.slice(0, 4).map((f) => {
                      const daysLeft = Math.ceil(
                        (new Date(f.follow_up_date).getTime() - nowMs) / 86400000,
                      );
                      return (
                        <Link
                          key={f.id}
                          href={`/doctor/patients/${encodeURIComponent(f.patient_id)}`}
                          className="glass-surface-subtle block rounded-2xl p-3 transition hover:bg-white"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-slate-800">{f.patient_name}</span>
                            <Badge tone={daysLeft <= 1 ? 'rose' : 'blue'}>
                              {new Date(f.follow_up_date).toLocaleDateString()}
                            </Badge>
                          </div>
                          <p className="mt-1 text-xs text-slate-500">{f.note}</p>
                        </Link>
                      );
                    })
                  )}
                </div>
              </GlassCard>

              <GlassCard>
                <div className="mb-3 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-rose-600" />
                  <h3 className="text-base font-bold text-slate-800">High-Severity Symptoms</h3>
                </div>
                <div className="space-y-2.5">
                  {(data?.recent_alerts || []).length === 0 ? (
                    <p className="text-xs text-slate-400">No severe symptoms reported recently.</p>
                  ) : (
                    data!.recent_alerts.map((a, i) => (
                      <Link
                        key={i}
                        href={`/doctor/patients/${encodeURIComponent(a.patient_id)}`}
                        className="glass-surface-subtle block rounded-2xl p-3 transition hover:bg-white"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold text-slate-800">{a.patient_name}</span>
                          <Badge tone="rose">Severity {a.severity}/5</Badge>
                        </div>
                        <p className="mt-1 text-xs text-slate-600">{a.symptom}</p>
                      </Link>
                    ))
                  )}
                </div>
              </GlassCard>

              <GlassCard>
                <div className="mb-3 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-teal-600" />
                  <h3 className="text-base font-bold text-slate-800">Recent Patient Activity</h3>
                </div>
                <div className="space-y-2.5">
                  {(data?.activity_feed || []).length === 0 ? (
                    <p className="text-xs text-slate-400">No recent patient messages.</p>
                  ) : (
                    data!.activity_feed.map((act, i) => (
                      <Link
                        key={i}
                        href={`/doctor/patients/${encodeURIComponent(act.patient_id)}`}
                        className="glass-surface-subtle block rounded-2xl p-3 transition hover:bg-white"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold text-slate-800">{act.patient_name}</span>
                          <span className="text-xs text-slate-400">
                            {new Date(act.timestamp).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs text-slate-600">{act.content}</p>
                      </Link>
                    ))
                  )}
                </div>
              </GlassCard>
            </div>
          </div>
        )}
      </AppShell>
    </RequireRole>
  );
}
