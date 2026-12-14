'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Cpu,
  Moon,
  Pill,
  Plus,
  RefreshCw,
  Search,
  SkipForward,
  Sun,
  Sunrise,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  apiDeleteExpired,
  apiGetDeviceSchedule,
  apiGetPillboxSlots,
  apiGetVoiceReminder,
  apiMarkDoseSkipped,
  apiMarkDoseTaken,
  ApiError,
} from '@/lib/api';
import { enqueueSyncAction } from '@/lib/offlineQueue';
import { speakAsNurse } from '@/lib/nurseVoice';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import type { DoseState, PillboxEntry, PillboxResponse } from '@/types';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { GlassCard } from '@/components/ui/GlassCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { DashboardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';

type FilterType = 'all' | 'due' | 'upcoming' | 'taken' | 'missed' | 'critical';

const SLOT_META: Array<{
  key: 'morning' | 'afternoon' | 'night';
  title: string;
  window: string;
  icon: React.ReactNode;
}> = [
  { key: 'morning', title: 'Morning Slot', window: '7:00 – 11:00 AM', icon: <Sunrise className="h-4 w-4 text-amber-600" /> },
  { key: 'afternoon', title: 'Afternoon Slot', window: '12:00 – 4:00 PM', icon: <Sun className="h-4 w-4 text-orange-500" /> },
  { key: 'night', title: 'Night Slot', window: '8:00 – 11:30 PM', icon: <Moon className="h-4 w-4 text-indigo-600" /> },
];

const STATUS_BADGE: Record<DoseState, { label: string; tone: 'emerald' | 'rose' | 'amber' | 'mint' | 'blue' | 'slate' }> = {
  taken: { label: 'Taken', tone: 'emerald' },
  missed: { label: 'Missed', tone: 'rose' },
  late: { label: 'Late — Take Soon', tone: 'amber' },
  active: { label: 'Due Now', tone: 'mint' },
  upcoming: { label: 'Upcoming', tone: 'blue' },
  skipped: { label: 'Skipped', tone: 'slate' },
  pending: { label: 'Pending', tone: 'amber' },
};

export default function PillboxPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { voiceOutput, language } = useTheme();
  const { showToast, confirm } = useToast();

  const [data, setData] = useState<PillboxResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterType>('all');
  const [collapsedSlots, setCollapsedSlots] = useState<Record<string, boolean>>({});
  const [missedOpen, setMissedOpen] = useState(true);
  const [iotOnline, setIotOnline] = useState(false);
  const [iotLastSync, setIotLastSync] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const fetchSlots = useCallback(
    async (silent = false) => {
      try {
        const res = await apiGetPillboxSlots();
        setData(res);
      } catch (err) {
        if (!silent) {
          showToast(err instanceof Error ? err.message : 'Unable to load pillbox.', 'error');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [showToast],
  );

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      await fetchSlots(silent);
    },
    [fetchSlots],
  );

  useEffect(() => {
    void Promise.resolve().then(() => fetchSlots(false));
    const timer = setInterval(() => void fetchSlots(true), 90000);
    return () => clearInterval(timer);
  }, [fetchSlots]);

  // IoT ESP8266 schedule sync every 30s (if NEXT_PUBLIC_ESP_KEY configured)
  useEffect(() => {
    if (!user?.patient_id) return undefined;
    let mounted = true;
    const pollIot = async () => {
      const iot = await apiGetDeviceSchedule(user.patient_id!);
      if (!mounted) return;
      if (iot?.medicines) {
        setIotOnline(true);
        setIotLastSync(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
        const hasHardwareTaken = iot.medicines.some((m) => m.status === 'taken');
        if (hasHardwareTaken) {
          load(true);
        }
      } else {
        setIotOnline(false);
      }
    };
    pollIot();
    const timer = setInterval(pollIot, 30000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [user?.patient_id, load]);

  const allEntries = useMemo<PillboxEntry[]>(() => {
    if (!data?.slots) return [];
    return [
      ...(data.slots.morning || []),
      ...(data.slots.afternoon || []),
      ...(data.slots.night || []),
    ];
  }, [data]);

  const filterCounts = useMemo(() => {
    return {
      all: allEntries.length,
      due: allEntries.filter((m) => m.status === 'active' || m.status === 'late').length,
      upcoming: allEntries.filter((m) => m.status === 'upcoming').length,
      taken: allEntries.filter((m) => m.status === 'taken').length,
      missed: allEntries.filter((m) => m.status === 'missed').length,
      critical: allEntries.filter((m) => m.is_critical).length,
    };
  }, [allEntries]);

  const matchesFilter = useCallback(
    (entry: PillboxEntry) => {
      if (search.trim() && !entry.name.toLowerCase().includes(search.trim().toLowerCase())) {
        return false;
      }
      if (filter === 'due') return entry.status === 'active' || entry.status === 'late';
      if (filter === 'upcoming') return entry.status === 'upcoming';
      if (filter === 'taken') return entry.status === 'taken';
      if (filter === 'missed') return entry.status === 'missed';
      if (filter === 'critical') return entry.is_critical;
      return true;
    },
    [filter, search],
  );

  const missedList = useMemo(
    () => allEntries.filter((m) => m.status === 'missed' && matchesFilter(m)),
    [allEntries, matchesFilter],
  );

  const handleDoseAction = async (med: PillboxEntry, action: 'taken' | 'skipped') => {
    const key = `${med.med_id}::${med.timing}`;
    setBusyKey(key);

    const prevSnapshot = data;
    const timestamp = new Date().toISOString();

    // Optimistic update
    if (data) {
      const nextSlots = {
        morning: data.slots.morning.map((m) =>
          m.med_id === med.med_id && m.timing === med.timing
            ? { ...m, status: action, can_take: false, can_skip: false }
            : m,
        ),
        afternoon: data.slots.afternoon.map((m) =>
          m.med_id === med.med_id && m.timing === med.timing
            ? { ...m, status: action, can_take: false, can_skip: false }
            : m,
        ),
        night: data.slots.night.map((m) =>
          m.med_id === med.med_id && m.timing === med.timing
            ? { ...m, status: action, can_take: false, can_skip: false }
            : m,
        ),
      };
      setData({ ...data, slots: nextSlots });
    }

    if (voiceOutput) {
      const spoken =
        language === 'HI'
          ? `${med.name} ${action === 'taken' ? 'ली जा चुकी है' : 'छोड़ दी गई'}`
          : `${med.name} marked as ${action}.`;
      speakAsNurse(spoken).catch(() => {});
    }

    try {
      if (action === 'taken') {
        await apiMarkDoseTaken(med.med_id, med.timing, timestamp);
      } else {
        await apiMarkDoseSkipped(med.med_id, med.timing, timestamp);
      }
      showToast(`${med.name} marked as ${action}.`, 'success');
      load(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      const isPermanentReject =
        (err instanceof ApiError && err.status >= 400 && err.status < 500) ||
        /Cannot mark|expired|recorded as/i.test(msg);

      if (isPermanentReject) {
        setData(prevSnapshot);
        showToast(msg || 'Cannot mark this dose right now.', 'error');
      } else {
        enqueueSyncAction({
          operation_type: action === 'taken' ? 'MARK_TAKEN' : 'MARK_SKIPPED',
          priority: 1,
          payload: { medicine_id: med.med_id, slot: med.timing },
          dedupe_key: `${action}_${med.med_id}_${med.timing}_${timestamp.slice(0, 10)}`,
        });
        showToast(`${med.name} saved offline and queued for sync.`, 'warning');
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleVoiceReminder = async (med: PillboxEntry) => {
    try {
      const res = await apiGetVoiceReminder(med.name, med.timing, language === 'HI' ? 'hi' : 'en');
      if (res?.audio_base64) {
        const audio = new Audio(`data:audio/mp3;base64,${res.audio_base64}`);
        audio.play().catch(() => {});
      } else {
        await speakAsNurse(
          `Reminder: please take ${med.name} ${med.dosage || ''} for your ${med.timing} slot.`,
        );
      }
    } catch {
      await speakAsNurse(`Reminder for ${med.name}`);
    }
  };

  const handleClearExpired = async () => {
    const ok = await confirm({
      title: 'Clear expired prescriptions?',
      message: 'Prescriptions whose duration has ended will be removed from your active pillbox.',
      confirmLabel: 'Clear Expired',
      tone: 'warning',
    });
    if (!ok) return;

    try {
      const res = await apiDeleteExpired();
      showToast(res.message || 'Expired prescriptions cleared.', 'success');
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to clear expired.', 'error');
    }
  };

  const renderMedRow = (med: PillboxEntry) => {
    const badge = STATUS_BADGE[med.status] || STATUS_BADGE.pending;
    const isBusy = busyKey === `${med.med_id}::${med.timing}`;
    const canAct = med.can_take || med.status === 'active' || med.status === 'late' || med.status === 'pending';

    return (
      <div
        key={`${med.med_id}-${med.timing}`}
        className={`glass-surface-subtle flex flex-wrap items-center justify-between gap-4 rounded-2xl p-4 transition ${
          med.is_critical ? 'border-rose-200/80' : ''
        }`}
      >
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-base font-bold text-slate-800">{med.name}</h4>
            <Badge tone={badge.tone}>{badge.label}</Badge>
            {med.is_critical && <Badge tone="rose">CRITICAL</Badge>}
          </div>
          <p className="text-xs text-slate-600">
            {med.dosage || 'Standard dose'} · Window {med.window_open_ist} – {med.window_close_ist}
          </p>
          {med.status === 'late' && (
            <p className="text-xs font-semibold text-amber-700">
              ⚠ Take before {med.late_window_ist || med.window_close_ist}
            </p>
          )}
          {med.status === 'missed' && (
            <p className="text-xs font-medium text-rose-700">
              Window closed at {med.window_close_ist}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleVoiceReminder(med)}
            className="rounded-xl border border-slate-200/70 bg-white/80 p-2 text-slate-500 transition hover:bg-white hover:text-teal-700"
            title="Play voice reminder"
            aria-label={`Play voice reminder for ${med.name}`}
          >
            <Volume2 className="h-4 w-4" />
          </button>

          {canAct && (
            <>
              <Button
                size="sm"
                loading={isBusy}
                onClick={() => handleDoseAction(med, 'taken')}
                icon={<Check className="h-3.5 w-3.5" />}
              >
                {med.status === 'late' ? 'Take Late' : 'Take'}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={isBusy}
                onClick={() => handleDoseAction(med, 'skipped')}
                icon={<SkipForward className="h-3.5 w-3.5" />}
              >
                Skip
              </Button>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <RequireRole allowedRoles={['patient']}>
      <AppShell
        title="Smart Pillbox"
        subtitle={
          data?.last_updated_ist
            ? `Updated ${data.last_updated_ist}`
            : new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })
        }
        actions={
          <div className="flex items-center gap-2">
            <Badge tone={iotOnline ? 'emerald' : 'slate'}>
              <Cpu className="h-3.5 w-3.5" />
              {iotOnline ? `IoT Online${iotLastSync ? ` · ${iotLastSync}` : ''}` : 'IoT Offline'}
            </Badge>
            <Button variant="secondary" size="sm" onClick={() => load()} icon={<RefreshCw className="h-3.5 w-3.5" />}>
              Refresh
            </Button>
            <Link href="/patient/scan">
              <Button size="sm" icon={<Plus className="h-4 w-4" />}>
                Add via Scan
              </Button>
            </Link>
          </div>
        }
      >
        {loading ? (
          <DashboardSkeleton />
        ) : (
          <div className="space-y-6">
            {/* Summary Strip */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <GlassCard variant="mint" padding="sm">
                <p className="text-xs font-medium text-slate-500">Taken Today</p>
                <p className="mt-1 text-2xl font-bold text-emerald-700">
                  {data?.summary?.taken ?? 0}
                </p>
              </GlassCard>
              <GlassCard variant="peach" padding="sm">
                <p className="text-xs font-medium text-slate-500">Late</p>
                <p className="mt-1 text-2xl font-bold text-amber-700">
                  {data?.summary?.late ?? 0}
                </p>
              </GlassCard>
              <GlassCard variant="rose" padding="sm">
                <p className="text-xs font-medium text-slate-500">Missed</p>
                <p className="mt-1 text-2xl font-bold text-rose-700">
                  {data?.summary?.missed ?? 0}
                </p>
              </GlassCard>
              <GlassCard variant="blue" padding="sm">
                <p className="text-xs font-medium text-slate-500">Upcoming / Due</p>
                <p className="mt-1 text-2xl font-bold text-sky-700">
                  {(data?.summary?.upcoming ?? 0) + (data?.summary?.active ?? 0)}
                </p>
              </GlassCard>
            </div>

            {data?.alert_message && (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-xs font-semibold text-rose-800">
                <span className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                  {data.alert_message}
                </span>
              </div>
            )}

            {/* Search & Filters */}
            <GlassCard padding="sm">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="w-full md:max-w-xs">
                  <Input
                    placeholder="Search medicines…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    leftIcon={<Search className="h-4 w-4" />}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: `All (${filterCounts.all})` },
                      { id: 'due', label: `Due Now (${filterCounts.due})` },
                      { id: 'upcoming', label: `Upcoming (${filterCounts.upcoming})` },
                      { id: 'taken', label: `Taken (${filterCounts.taken})` },
                      { id: 'missed', label: `Missed (${filterCounts.missed})` },
                      { id: 'critical', label: `Critical (${filterCounts.critical})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilter(tab.id)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                        filter === tab.id
                          ? 'bg-teal-600 text-white shadow-xs'
                          : 'bg-white/80 text-slate-600 hover:bg-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleClearExpired}
                    icon={<Trash2 className="h-3.5 w-3.5" />}
                  >
                    Clear Expired
                  </Button>
                </div>
              </div>
            </GlassCard>

            {allEntries.length === 0 ? (
              <EmptyState
                icon={<Pill className="h-6 w-6" />}
                title="No medicines scheduled today"
                description="Scan a prescription or ask your doctor to issue a digital prescription."
                actionLabel="Scan Prescription"
                onAction={() => router.push('/patient/scan')}
              />
            ) : (
              <div className="space-y-5">
                {/* Missed Accordion when in All view */}
                {filter === 'all' && missedList.length > 0 && (
                  <GlassCard variant="rose" padding="sm">
                    <button
                      type="button"
                      onClick={() => setMissedOpen((o) => !o)}
                      className="flex w-full items-center justify-between px-2 py-1 text-left"
                    >
                      <span className="flex items-center gap-2 text-sm font-bold text-rose-900">
                        <Clock className="h-4 w-4 text-rose-600" />
                        Missed Earlier Today ({missedList.length})
                      </span>
                      {missedOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </button>
                    {missedOpen && <div className="mt-3 space-y-2.5">{missedList.map(renderMedRow)}</div>}
                  </GlassCard>
                )}

                {/* Slot Sections */}
                {SLOT_META.map((slot) => {
                  const slotItems = (data?.slots?.[slot.key] || []).filter((entry) => {
                    if (filter === 'all' && entry.status === 'missed') return false;
                    return matchesFilter(entry);
                  });
                  if (slotItems.length === 0 && filter !== 'all') return null;

                  const takenInSlot = (data?.slots?.[slot.key] || []).filter((m) => m.status === 'taken').length;
                  const totalInSlot = (data?.slots?.[slot.key] || []).length;
                  const pct = totalInSlot > 0 ? Math.round((takenInSlot / totalInSlot) * 100) : 0;
                  const collapsed = Boolean(collapsedSlots[slot.key]);

                  return (
                    <GlassCard key={slot.key} padding="md">
                      <button
                        type="button"
                        onClick={() => setCollapsedSlots((p) => ({ ...p, [slot.key]: !p[slot.key] }))}
                        className="flex w-full flex-wrap items-center justify-between gap-3 text-left"
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/80 shadow-xs">
                            {slot.icon}
                          </div>
                          <div>
                            <h3 className="text-base font-bold text-slate-800">{slot.title}</h3>
                            <p className="text-xs text-slate-500">{slot.window}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <Badge tone={takenInSlot === totalInSlot && totalInSlot > 0 ? 'emerald' : 'mint'}>
                            {takenInSlot}/{totalInSlot} taken
                          </Badge>
                          {collapsed ? (
                            <ChevronDown className="h-4 w-4 text-slate-400" />
                          ) : (
                            <ChevronUp className="h-4 w-4 text-slate-400" />
                          )}
                        </div>
                      </button>

                      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70">
                        <div
                          className="h-full rounded-full bg-teal-600 transition-all duration-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      {!collapsed && (
                        <div className="mt-4 space-y-2.5">
                          {slotItems.length > 0 ? (
                            slotItems.map(renderMedRow)
                          ) : (
                            <p className="py-2 text-xs text-slate-400">
                              No medicines matching current filter in this slot.
                            </p>
                          )}
                        </div>
                      )}
                    </GlassCard>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </AppShell>
    </RequireRole>
  );
}
