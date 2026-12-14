'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, ChevronRight, RefreshCw, Search, UserPlus, Users } from 'lucide-react';
import {
  apiAssignPatient,
  apiGetDoctorAnalyticsPatients,
  apiGetDoctorPatients,
  apiSearchAllPatients,
} from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { DoctorPatientItem } from '@/types';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { GlassCard } from '@/components/ui/GlassCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { ListSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';

type StatusFilter = 'all' | 'critical' | 'active' | 'stable';

function DoctorPatientsInner() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();

  const openAddParam = searchParams.get('add') === '1';

  const [patients, setPatients] = useState<DoctorPatientItem[]>([]);
  const [analyticsMap, setAnalyticsMap] = useState<Record<string, { adherence_7d?: number; risk_level?: string }>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterOverride, setFilterOverride] = useState<StatusFilter | null>(null);
  const paramFilter = searchParams.get('filter');
  const filter: StatusFilter =
    filterOverride ??
    (paramFilter === 'all' || paramFilter === 'critical' || paramFilter === 'active' || paramFilter === 'stable'
      ? paramFilter
      : 'all');
  const setFilter = setFilterOverride;

  // Add / Search modal
  const [searchOpen, setSearchOpen] = useState(openAddParam);
  const [idDigits, setIdDigits] = useState('');
  const [searchResults, setSearchResults] = useState<
    Array<{
      user_id: string;
      patient_id: string;
      name: string;
      age?: number;
      gender?: string;
      is_assigned: boolean;
    }>
  >([]);
  const [searching, setSearching] = useState(false);
  const [assigningId, setAssigningId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [listRes, anRes] = await Promise.allSettled([
        apiGetDoctorPatients(),
        apiGetDoctorAnalyticsPatients(),
      ]);
      if (listRes.status === 'fulfilled') setPatients(listRes.value.patients || []);
      if (anRes.status === 'fulfilled' && Array.isArray(anRes.value)) {
        const map: Record<string, { adherence_7d?: number; risk_level?: string }> = {};
        anRes.value.forEach((a) => {
          map[a.user_id] = { adherence_7d: a.adherence_7d, risk_level: a.risk_level };
        });
        setAnalyticsMap(map);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  const runSearchPatients = useCallback(async (digits: string) => {
    setSearching(true);
    try {
      const q = digits ? `P-${digits}` : '';
      const res = await apiSearchAllPatients(q, 20);
      setSearchResults(res.patients || []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Patient search failed.', 'error');
    } finally {
      setSearching(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (searchOpen) {
      void Promise.resolve().then(() => runSearchPatients(idDigits));
    }
  }, [searchOpen, idDigits, runSearchPatients]);

  const handleAssign = async (patientUserId: string) => {
    setAssigningId(patientUserId);
    try {
      const res = await apiAssignPatient(patientUserId);
      showToast(res.message || 'Patient linked to your panel.', 'success');
      await Promise.all([load(), runSearchPatients(idDigits)]);
    } catch (err) {
      showToast(
        err instanceof Error
          ? `${err.message} Patients can also link themselves using your Doctor ID (${user?.patient_id || ''}).`
          : 'Could not assign patient.',
        'error',
      );
    } finally {
      setAssigningId(null);
    }
  };

  const filtered = useMemo(() => {
    return patients.filter((p) => {
      if (filter !== 'all' && p.status !== filter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return p.name.toLowerCase().includes(q) || p.condition.toLowerCase().includes(q);
      }
      return true;
    });
  }, [patients, filter, search]);

  return (
    <RequireRole allowedRoles={['doctor']}>
      <AppShell
        title="My Patients"
        subtitle={`${patients.length} assigned patient(s) · Doctor ID: ${user?.patient_id || '—'}`}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={load} icon={<RefreshCw className="h-3.5 w-3.5" />}>
              Refresh
            </Button>
            <Button
              variant="blue"
              size="sm"
              onClick={() => setSearchOpen(true)}
              icon={<UserPlus className="h-4 w-4" />}
            >
              Find / Link Patient
            </Button>
          </div>
        }
      >
        <div className="space-y-5">
          {/* Search & Status Filters */}
          <GlassCard padding="sm">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="w-full md:max-w-sm">
                <Input
                  placeholder="Search by patient name or condition…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  leftIcon={<Search className="h-4 w-4" />}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'critical', label: 'Critical' },
                    { id: 'active', label: 'Active' },
                    { id: 'stable', label: 'Stable' },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setFilter(chip.id)}
                    className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                      filter === chip.id
                        ? 'bg-sky-600 text-white shadow-xs'
                        : 'bg-card/80 text-slate-600 hover:bg-card'
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>
          </GlassCard>

          {loading ? (
            <ListSkeleton rows={5} />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={<Users className="h-6 w-6" />}
              title="No matching patients"
              description={
                patients.length === 0
                  ? `Share your Doctor ID (${user?.patient_id || 'D-xxxxxx'}) with patients or link them via Find Patient.`
                  : 'Adjust your search or status filter.'
              }
              actionLabel="Find Patient"
              onAction={() => setSearchOpen(true)}
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filtered.map((p) => {
                const an = analyticsMap[p.id];
                const tone =
                  p.status === 'critical' ? 'rose' : p.status === 'active' ? 'amber' : 'emerald';
                return (
                  <Link key={p.id} href={`/doctor/patients/${encodeURIComponent(p.id)}`}>
                    <GlassCard
                      interactive
                      variant={p.status === 'critical' ? 'rose' : 'default'}
                      className="flex h-full flex-col justify-between gap-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sm font-bold text-sky-800">
                            {p.name.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <h3 className="text-base font-bold text-slate-800">{p.name}</h3>
                            <p className="text-xs text-slate-500">
                              Age {p.age} · {p.condition}
                            </p>
                          </div>
                        </div>
                        <Badge tone={tone}>{p.status.toUpperCase()}</Badge>
                      </div>

                      <div className="flex items-center justify-between border-t border-slate-200/60 pt-3 text-xs text-slate-600">
                        <span>
                          7d Adherence:{' '}
                          <strong className="text-slate-800">
                            {an?.adherence_7d !== undefined ? `${Math.round(an.adherence_7d)}%` : 'View chart'}
                          </strong>
                        </span>
                        <span className="inline-flex items-center gap-1 font-bold text-sky-700">
                          Open Chart <ChevronRight className="h-4 w-4" />
                        </span>
                      </div>
                    </GlassCard>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Find / Link Patient Modal */}
        <Modal
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
          title={user?.self_assign_enabled === false ? 'Add a Patient' : 'Find & Link Patient'}
          subtitle={
            user?.self_assign_enabled === false
              ? 'Patients connect to you with your Doctor ID'
              : `Enter numeric digits after P- (or share your Doctor ID ${user?.patient_id || ''})`
          }
        >
          {user?.self_assign_enabled === false ? (
            <div className="space-y-4 text-center">
              <p className="text-sm text-slate-600">
                Give this ID to your patient. They enter it under <b>My Doctor</b> in the MediSync app
                or website, and then appear in your patient list.
              </p>
              <p className="select-all font-mono text-3xl font-extrabold text-slate-900">
                {user?.patient_id}
              </p>
              <Button
                onClick={() => {
                  navigator.clipboard?.writeText(user?.patient_id || '');
                  showToast('Doctor ID copied.', 'success');
                }}
              >
                Copy Doctor ID
              </Button>
            </div>
          ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <span className="flex h-11 items-center rounded-2xl border border-slate-200 bg-slate-100 px-3.5 font-mono text-sm font-bold text-slate-700">
                P-
              </span>
              <Input
                placeholder="614961"
                value={idDigits}
                onChange={(e) => setIdDigits(e.target.value.replace(/\D/g, ''))}
                className="font-mono"
              />
            </div>

            <div className="max-h-72 space-y-2.5 overflow-y-auto">
              {searching ? (
                <p className="py-6 text-center text-xs text-slate-400">Searching…</p>
              ) : searchResults.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  No patients found. In strict environments, patients self-link using your Doctor ID{' '}
                  <span className="font-mono font-bold">{user?.patient_id}</span>.
                </p>
              ) : (
                searchResults.map((item) => (
                  <div
                    key={item.user_id}
                    className="glass-surface-subtle flex items-center justify-between gap-3 rounded-2xl p-3"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-800">{item.name}</p>
                      <p className="text-xs text-slate-500">
                        <span className="font-mono">{item.patient_id}</span>
                        {item.age ? ` · Age ${item.age}` : ''}
                        {item.gender ? ` · ${item.gender}` : ''}
                      </p>
                    </div>
                    {item.is_assigned ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setSearchOpen(false);
                          router.push(`/doctor/patients/${encodeURIComponent(item.user_id)}`);
                        }}
                        icon={<CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                      >
                        View Chart
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="blue"
                        loading={assigningId === item.user_id}
                        onClick={() => handleAssign(item.user_id)}
                        icon={<UserPlus className="h-4 w-4" />}
                      >
                        Link
                      </Button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
          )}
        </Modal>
      </AppShell>
    </RequireRole>
  );
}

export default function DoctorPatientsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <DoctorPatientsInner />
    </Suspense>
  );
}
