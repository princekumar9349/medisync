'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  Flame,
  Pill,
  RefreshCw,
  ShieldAlert,
  SkipForward,
  Sparkles,
  Thermometer,
  Trash2,
} from 'lucide-react';
import {
  ACTIVE_EMERGENCY_KEY,
  DISMISSED_EMERGENCY_KEY,
  apiGetEmergencyStatus,
  apiGetInsights,
  apiGetMyDoctors,
  apiGetPillboxSlots,
  apiGetPrescriptions,
  apiGetWeeklyAdherence,
  apiMarkDoseSkipped,
  apiMarkDoseTaken,
  apiPatientDeleteMedicine,
  apiTriggerEmergency,
} from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import type {
  EmergencyRecord,
  InsightsResponse,
  PillboxEntry,
  UserPrescription,
  WeeklyAdherenceResponse,
} from '@/types';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { GlassCard } from '@/components/ui/GlassCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { AdherenceRing } from '@/components/ui/AdherenceRing';
import { AdherenceBarChart } from '@/components/ui/Charts';
import { CelebrationBanner } from '@/components/ui/CelebrationBanner';
import { DashboardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';

export default function PatientDashboardPage() {
  const router = useRouter();
  const { showToast, confirm } = useToast();

  const [insights, setInsights] = useState<InsightsResponse | null>(null);
  const [weekly, setWeekly] = useState<WeeklyAdherenceResponse | null>(null);
  const [prescriptions, setPrescriptions] = useState<UserPrescription[]>([]);
  const [emergency, setEmergency] = useState<EmergencyRecord | null>(null);
  const [expandedRx, setExpandedRx] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [hasDoctor, setHasDoctor] = useState(true);
  const [sosBusy, setSosBusy] = useState(false);
  const [dueDoses, setDueDoses] = useState<PillboxEntry[]>([]);
  const [doseBusy, setDoseBusy] = useState<string | null>(null);

  const fetchDashboard = useCallback(async () => {
    try {
      const [insRes, wkRes, rxRes, emRes, pbRes] = await Promise.allSettled([
        apiGetInsights(),
        apiGetWeeklyAdherence(),
        apiGetPrescriptions(20, 0),
        apiGetEmergencyStatus(),
        apiGetPillboxSlots(),
      ]);

      // Doses that can be marked right now (inside their time window)
      if (pbRes.status === 'fulfilled') {
        const s = pbRes.value.slots;
        setDueDoses([...s.morning, ...s.afternoon, ...s.night].filter((m) => m.can_take));
      }

      if (insRes.status === 'fulfilled') setInsights(insRes.value);
      if (wkRes.status === 'fulfilled') setWeekly(wkRes.value);
      if (rxRes.status === 'fulfilled') setPrescriptions(rxRes.value.prescriptions || []);
      if (emRes.status === 'fulfilled') {
        if (
          emRes.value.has_active &&
          emRes.value.emergency &&
          emRes.value.emergency.status !== 'resolved' &&
          emRes.value.emergency.status !== 'cancelled'
        ) {
          const eid = emRes.value.emergency.id || emRes.value.emergency.emergency_id || '';
          const dismissedId = window.localStorage.getItem(DISMISSED_EMERGENCY_KEY);
          if (dismissedId && eid && dismissedId === eid) {
            setEmergency(null);
            window.localStorage.removeItem(ACTIVE_EMERGENCY_KEY);
          } else {
            setEmergency(emRes.value.emergency);
            window.localStorage.setItem(ACTIVE_EMERGENCY_KEY, JSON.stringify(emRes.value.emergency));
          }
        } else {
          setEmergency(null);
          window.localStorage.removeItem(ACTIVE_EMERGENCY_KEY);
          window.localStorage.removeItem(DISMISSED_EMERGENCY_KEY);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const markDose = async (med: PillboxEntry, action: 'taken' | 'skipped') => {
    const key = `${med.med_id}::${med.timing}`;
    setDoseBusy(key);
    try {
      const stamp = new Date().toISOString();
      if (action === 'taken') await apiMarkDoseTaken(med.med_id, med.timing, stamp);
      else await apiMarkDoseSkipped(med.med_id, med.timing, stamp);
      showToast(`${med.name} marked as ${action}.`, 'success');
      setDueDoses((prev) => prev.filter((m) => `${m.med_id}::${m.timing}` !== key));
      void fetchDashboard();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update this dose.', 'error');
    } finally {
      setDoseBusy(null);
    }
  };

  useEffect(() => {
    apiGetMyDoctors()
      .then((res) => setHasDoctor(res.doctors.length > 0))
      .catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    await fetchDashboard();
  }, [fetchDashboard]);

  useEffect(() => {
    Promise.resolve().then(() => {
      try {
        const cached = window.localStorage.getItem(ACTIVE_EMERGENCY_KEY);
        if (cached) {
          const parsed = JSON.parse(cached) as EmergencyRecord;
          const eid = parsed.id || parsed.emergency_id || '';
          const dismissedId = window.localStorage.getItem(DISMISSED_EMERGENCY_KEY);
          if (!dismissedId || !eid || dismissedId !== eid) {
            setEmergency(parsed);
          }
        }
      } catch {
        // ignore
      }
    });
    void fetchDashboard();
  }, [fetchDashboard]);

  // Poll active emergency every 12s
  useEffect(() => {
    if (!emergency) return undefined;
    const timer = setInterval(async () => {
      try {
        const res = await apiGetEmergencyStatus();
        if (
          !res.has_active ||
          !res.emergency ||
          res.emergency.status === 'resolved' ||
          res.emergency.status === 'cancelled'
        ) {
          setEmergency(null);
          window.localStorage.removeItem(ACTIVE_EMERGENCY_KEY);
          window.localStorage.removeItem(DISMISSED_EMERGENCY_KEY);
        } else {
          const eid = res.emergency.id || res.emergency.emergency_id || '';
          const dismissedId = window.localStorage.getItem(DISMISSED_EMERGENCY_KEY);
          if (dismissedId && eid && dismissedId === eid) {
            setEmergency(null);
            window.localStorage.removeItem(ACTIVE_EMERGENCY_KEY);
          } else {
            setEmergency(res.emergency);
          }
        }
      } catch {
        // ignore transient error
      }
    }, 12000);
    return () => clearInterval(timer);
  }, [emergency]);

  const handleDashboardSOS = async () => {
    const ok = await confirm({
      title: 'Send Emergency SOS?',
      message: 'This alerts your assigned doctor immediately. For life-threatening emergencies, also call 112.',
      confirmLabel: 'Send SOS Alert',
      tone: 'danger',
    });
    if (!ok) return;

    setSosBusy(true);
    try {
      window.localStorage.removeItem(DISMISSED_EMERGENCY_KEY);
      const res = await apiTriggerEmergency('Patient triggered SOS from web dashboard');
      if (res.emergency) {
        setEmergency(res.emergency);
        window.localStorage.setItem(ACTIVE_EMERGENCY_KEY, JSON.stringify(res.emergency));
      }
      showToast('Emergency SOS sent to your doctor.', 'warning');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send SOS. Please call 112.', 'error');
    } finally {
      setSosBusy(false);
    }
  };

  const handleDismissEmergencyBanner = async () => {
    const ok = await confirm({
      title: 'Cancel / Dismiss SOS banner?',
      message: 'Your doctor may still review the active alert on their panel until resolved.',
      confirmLabel: 'Cancel SOS Banner',
      tone: 'warning',
    });
    if (!ok) return;
    const eid = emergency?.id || emergency?.emergency_id;
    if (eid) {
      window.localStorage.setItem(DISMISSED_EMERGENCY_KEY, eid);
    }
    setEmergency(null);
    window.localStorage.removeItem(ACTIVE_EMERGENCY_KEY);
    showToast('Emergency SOS banner dismissed.', 'info');
  };

  const handleDeleteMed = async (rxId: string, medIdx: number, medName: string) => {
    const ok = await confirm({
      title: `Remove ${medName}?`,
      message: 'This deletes the medicine from this scanned prescription.',
      confirmLabel: 'Remove',
      tone: 'danger',
    });
    if (!ok) return;

    try {
      await apiPatientDeleteMedicine(rxId, medIdx);
      showToast(`${medName} removed.`, 'info');
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not remove medicine.', 'error');
    }
  };

  const adherencePct = Math.round((insights?.adherence_rate ?? 0) * 100);
  const streak = insights?.current_streak ?? 0;
  const risk = insights?.risk_level || 'low';

  const weeklyChartData = (weekly?.labels || []).map((label, i) => ({
    label,
    percentage: weekly?.percentages?.[i] ?? 0,
    taken: weekly?.taken?.[i] ?? 0,
    missed: weekly?.missed?.[i] ?? 0,
  }));

  return (
    <RequireRole allowedRoles={['patient']}>
      <AppShell
        title="Health Overview"
        subtitle="Your medication adherence, AI insights, and prescriptions"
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
            {/* Active SOS Banner */}
            {emergency && (
              <GlassCard variant="rose">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-rose-600" />
                    <div>
                      <p className="text-base font-bold text-rose-900">
                        Emergency SOS Active
                      </p>
                      <p className="text-sm text-rose-800">
                        {emergency.status === 'accepted'
                          ? `Accepted by Dr. ${emergency.responder_name || 'Doctor'} — open Emergency Console for live chat.`
                          : 'Waiting for doctor response… Call 112 if immediate medical help is needed.'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link href="/patient/emergency">
                      <Button variant="danger" size="sm">
                        Open SOS Console
                      </Button>
                    </Link>
                    <Button variant="secondary" size="sm" onClick={handleDismissEmergencyBanner}>
                      Cancel SOS
                    </Button>
                  </div>
                </div>
              </GlassCard>
            )}

            {/* Milestone Celebration */}
            <CelebrationBanner streak={streak} />

            {!hasDoctor && (
              <GlassCard variant="blue" className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-slate-800">Connect your doctor</p>
                  <p className="text-xs text-slate-600">
                    Add your Doctor ID so your doctor can follow your medicines and chat with you.
                  </p>
                </div>
                <Link href="/patient/doctor">
                  <Button variant="blue" size="sm">Add doctor</Button>
                </Link>
              </GlassCard>
            )}

            {/* Top Grid: Adherence Overview + Quick Actions */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <GlassCard variant="mint" className="lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-teal-800">
                      Adherence Overview
                    </p>
                    <h2 className="mt-1 text-xl font-bold text-slate-800">Overall Dose Consistency</h2>
                  </div>
                  <Badge tone={risk === 'high' ? 'rose' : risk === 'medium' ? 'amber' : 'emerald'}>
                    {risk === 'high' ? 'High Risk' : risk === 'medium' ? 'Medium Risk' : 'Low Risk'}
                  </Badge>
                </div>

                <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row">
                  <AdherenceRing percentage={adherencePct} size={138} />
                  <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-3">
                    <div className="glass-surface-subtle rounded-2xl p-3.5">
                      <p className="text-xs font-medium text-slate-500">Taken</p>
                      <p className="mt-1 text-xl font-bold text-emerald-700">
                        {insights?.total_doses_taken ?? 0}
                      </p>
                    </div>
                    <div className="glass-surface-subtle rounded-2xl p-3.5">
                      <p className="text-xs font-medium text-slate-500">Missed</p>
                      <p className="mt-1 text-xl font-bold text-rose-600">
                        {insights?.total_doses_missed ?? 0}
                      </p>
                    </div>
                    <div className="glass-surface-subtle rounded-2xl p-3.5">
                      <p className="text-xs font-medium text-slate-500">Expected</p>
                      <p className="mt-1 text-xl font-bold text-slate-800">
                        {insights?.total_doses_expected ?? 0}
                      </p>
                    </div>
                    <div className="glass-surface-subtle col-span-2 flex items-center justify-between rounded-2xl px-4 py-3 sm:col-span-3">
                      <div className="flex items-center gap-2.5">
                        <Flame className="h-5 w-5 text-amber-500" />
                        <span className="text-sm font-semibold text-slate-700">Current Streak</span>
                      </div>
                      <span className="text-lg font-bold text-teal-700">
                        {streak} day{streak === 1 ? '' : 's'}
                      </span>
                    </div>
                  </div>
                </div>
              </GlassCard>

              {/* Quick Actions */}
              <GlassCard variant="lavender" className="flex flex-col justify-between lg:col-span-5">
                <div>
                  <p className="text-xs font-semibold text-violet-800">
                    Quick Actions
                  </p>
                  <h2 className="mt-1 text-lg font-bold text-slate-800">Care Shortcuts</h2>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <Link
                    href="/patient/pillbox"
                    className="glass-surface-subtle flex flex-col gap-2 rounded-2xl p-3.5 transition hover:bg-card/90"
                  >
                    <Pill className="h-5 w-5 text-teal-600" />
                    <span className="text-sm font-bold text-slate-800">Today&apos;s Pillbox</span>
                    <span className="text-xs text-slate-500">Mark taken / skip doses</span>
                  </Link>
                  <Link
                    href="/patient/scan"
                    className="glass-surface-subtle flex flex-col gap-2 rounded-2xl p-3.5 transition hover:bg-card/90"
                  >
                    <Camera className="h-5 w-5 text-violet-600" />
                    <span className="text-sm font-bold text-slate-800">Scan Rx</span>
                    <span className="text-xs text-slate-500">AI prescription OCR</span>
                  </Link>
                  <Link
                    href="/patient/symptoms"
                    className="glass-surface-subtle flex flex-col gap-2 rounded-2xl p-3.5 transition hover:bg-card/90"
                  >
                    <Thermometer className="h-5 w-5 text-amber-600" />
                    <span className="text-sm font-bold text-slate-800">Report Symptom</span>
                    <span className="text-xs text-slate-500">Notify your doctor</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleDashboardSOS}
                    disabled={sosBusy}
                    className="flex flex-col gap-2 rounded-2xl border border-rose-200 bg-rose-50/85 p-3.5 text-left transition hover:bg-rose-100"
                  >
                    <AlertTriangle className="h-5 w-5 text-rose-600" />
                    <span className="text-sm font-bold text-rose-900">
                      {sosBusy ? 'Sending SOS…' : 'Trigger SOS'}
                    </span>
                    <span className="text-xs text-rose-700">Urgent doctor alert</span>
                  </button>
                </div>
              </GlassCard>
            </div>

            {/* Doses that can be marked now */}
            {dueDoses.length > 0 && (
              <GlassCard variant="mint">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-800">Take now</h2>
                    <p className="text-xs text-slate-500">Mark each dose as taken or skipped</p>
                  </div>
                  <Link href="/patient/pillbox" className="text-xs font-bold text-teal-700 hover:underline">
                    Full pillbox →
                  </Link>
                </div>
                <div className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  {dueDoses.map((med) => {
                    const key = `${med.med_id}::${med.timing}`;
                    return (
                      <div key={key} className="glass-surface-subtle flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-800">{med.name}</p>
                          <p className="text-xs capitalize text-slate-500">
                            {[med.dosage, med.timing].filter(Boolean).join(' · ')}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            loading={doseBusy === key}
                            onClick={() => markDose(med, 'taken')}
                            icon={<Check className="h-3.5 w-3.5" />}
                          >
                            {med.status === 'late' ? 'Take Late' : 'Take'}
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={doseBusy === key}
                            onClick={() => markDose(med, 'skipped')}
                            icon={<SkipForward className="h-3.5 w-3.5" />}
                          >
                            Skip
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </GlassCard>
            )}

            {/* 7-Day Adherence Chart & AI Recommendations */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <GlassCard className="lg:col-span-7">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-slate-800">7-Day Adherence Trend</h2>
                    <p className="text-xs text-slate-500">Daily dose completion percentage</p>
                  </div>
                  <Link
                    href="/patient/analytics"
                    className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 hover:underline"
                  >
                    <BarChart3 className="h-3.5 w-3.5" />
                    Full Insights →
                  </Link>
                </div>
                <div className="mt-4">
                  <AdherenceBarChart data={weeklyChartData} />
                </div>
              </GlassCard>

              <GlassCard variant="blue" className="lg:col-span-5">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-sky-700" />
                  <h2 className="text-base font-bold text-slate-800">AI Recommendations</h2>
                </div>
                <div className="mt-4 space-y-2.5">
                  {(insights?.recommendations || []).length > 0 ? (
                    insights!.recommendations.slice(0, 4).map((rec, i) => (
                      <div
                        key={i}
                        className="glass-surface-subtle flex items-start gap-2.5 rounded-2xl px-3.5 py-2.5 text-sm text-slate-700"
                      >
                        <Activity className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                        <span>{rec}</span>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-slate-500">
                      Keep logging doses in your Pillbox to unlock personalized adherence guidance.
                    </p>
                  )}
                </div>
              </GlassCard>
            </div>

            {/* Scanned / Recorded Prescriptions */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-800">
                    Recorded Medication Plans ({prescriptions.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Active schedules saved from scans and digital prescriptions
                  </p>
                </div>
                <Link href="/patient/prescriptions">
                  <Button variant="secondary" size="sm" icon={<FileText className="h-4 w-4" />}>
                    Digital Prescriptions
                  </Button>
                </Link>
              </div>

              {prescriptions.length === 0 ? (
                <EmptyState
                  icon={<FileText className="h-6 w-6" />}
                  title="No saved prescriptions yet"
                  description="Scan a prescription photo or link your doctor to begin tracking doses automatically."
                  actionLabel="Scan a Prescription"
                  onAction={() => router.push('/patient/scan')}
                />
              ) : (
                <div className="space-y-3">
                  {prescriptions.map((rx) => {
                    const isOpen = Boolean(expandedRx[rx.id]);
                    return (
                      <GlassCard key={rx.id} padding="sm">
                        <button
                          type="button"
                          onClick={() => setExpandedRx((p) => ({ ...p, [rx.id]: !p[rx.id] }))}
                          className="flex w-full items-center justify-between gap-4 text-left"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="text-base font-bold text-slate-800">
                                {rx.possible_condition || 'Medication Plan'}
                              </h3>
                              <Badge tone="mint">{rx.medicines?.length || 0} medicine(s)</Badge>
                            </div>
                            {rx.created_at && (
                              <p className="mt-0.5 text-xs text-slate-500">
                                Added {new Date(rx.created_at).toLocaleDateString()}
                              </p>
                            )}
                          </div>
                          {isOpen ? (
                            <ChevronUp className="h-5 w-5 text-slate-400" />
                          ) : (
                            <ChevronDown className="h-5 w-5 text-slate-400" />
                          )}
                        </button>

                        {isOpen && (
                          <div className="mt-4 space-y-3 border-t border-slate-200/60 pt-4">
                            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                              {rx.medicines?.map((med, idx) => (
                                <div
                                  key={`${med.name}-${idx}`}
                                  className="glass-surface-subtle flex items-center justify-between gap-3 rounded-2xl p-3"
                                >
                                  <div>
                                    <p className="text-sm font-bold text-slate-800">{med.name}</p>
                                    <p className="text-xs text-slate-500">
                                      {[med.dosage, med.timing, med.instructions].filter(Boolean).join(' · ') ||
                                        'Scheduled medicine'}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteMed(rx.id, idx, med.name)}
                                    className="rounded-xl p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                                    aria-label={`Remove ${med.name}`}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              ))}
                            </div>

                            {rx.doctor_advice && rx.doctor_advice.length > 0 && (
                              <div className="rounded-2xl bg-sky-50/70 p-3 text-xs text-slate-700">
                                <span className="font-bold text-sky-900">Doctor&apos;s Advice: </span>
                                {rx.doctor_advice.join(' • ')}
                              </div>
                            )}
                          </div>
                        )}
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
