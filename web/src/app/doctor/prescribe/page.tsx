'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ChevronRight,
  Copy,
  FilePlus2,
  FileText,
  PenTool,
  Pill,
  Search,
} from 'lucide-react';
import { apiGetDoctorPatients, apiGetDoctorProfile } from '@/lib/api';
import { rxGetMedicines, rxGetTemplate, rxList } from '@/lib/rxApi';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { DigitalRx, DoctorPatientItem, RxTemplate } from '@/types';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { GlassCard } from '@/components/ui/GlassCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { DashboardSkeleton } from '@/components/ui/Skeleton';

export default function DoctorRxHubPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [template, setTemplate] = useState<RxTemplate | null>(null);
  const [medCount, setMedCount] = useState(0);
  const [patients, setPatients] = useState<DoctorPatientItem[]>([]);
  const [recentRx, setRecentRx] = useState<DigitalRx[]>([]);
  const [doctorId, setDoctorId] = useState(user?.patient_id || '');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [tplRes, medsRes, patRes, rxRes, profRes] = await Promise.allSettled([
        rxGetTemplate(),
        rxGetMedicines(),
        apiGetDoctorPatients(),
        rxList(),
        apiGetDoctorProfile(),
      ]);
      if (tplRes.status === 'fulfilled') setTemplate(tplRes.value);
      if (medsRes.status === 'fulfilled') setMedCount(medsRes.value.medicines?.length || 0);
      if (patRes.status === 'fulfilled') setPatients(patRes.value.patients || []);
      if (rxRes.status === 'fulfilled') setRecentRx((rxRes.value.prescriptions || []).slice(0, 5));
      if (profRes.status === 'fulfilled' && profRes.value.patient_id) {
        setDoctorId(profRes.value.patient_id);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  const matchingPatients = patients
    .filter((p) => !search.trim() || p.name.toLowerCase().includes(search.trim().toLowerCase()))
    .slice(0, 8);

  return (
    <RequireRole allowedRoles={['doctor']}>
      <AppShell
        title="Prescription Hub"
        subtitle="Manage letterhead, saved medicines, and issue digital prescriptions"
        actions={
          <Link href="/doctor/prescribe/new">
            <Button variant="blue" size="sm" icon={<FilePlus2 className="h-4 w-4" />}>
              Compose Rx
            </Button>
          </Link>
        }
      >
        {loading ? (
          <DashboardSkeleton />
        ) : (
          <div className="space-y-6">
            {/* Step 1 & Step 2 Cards */}
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <GlassCard variant={template?.registration_number ? 'mint' : 'peach'} className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Badge tone={template?.registration_number ? 'emerald' : 'amber'}>
                      1. Prescription Format
                    </Badge>
                    <h2 className="mt-2 text-lg font-bold text-slate-800">
                      {template?.clinic_name || 'Clinic Letterhead & Signature'}
                    </h2>
                    <p className="mt-1 text-xs text-slate-600">
                      {template?.registration_number
                        ? `Reg: ${template.registration_number} · ${template.paper_size} paper`
                        : 'Required before your first prescription: set your medical registration number.'}
                    </p>
                  </div>
                  <PenTool className="h-5 w-5 text-teal-700" />
                </div>
                <Link href="/doctor/prescribe/template">
                  <Button variant="secondary" size="sm">
                    {template?.registration_number ? 'Edit Format & Signature' : 'Set Up Format'}
                  </Button>
                </Link>
              </GlassCard>

              <GlassCard variant="lavender" className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Badge tone="lavender">2. My Medicines</Badge>
                    <h2 className="mt-2 text-lg font-bold text-slate-800">
                      {medCount} Saved Medicine Template(s)
                    </h2>
                    <p className="mt-1 text-xs text-slate-600">
                      Save common formulations and timings for one-click prescribing.
                    </p>
                  </div>
                  <Pill className="h-5 w-5 text-violet-700" />
                </div>
                <Link href="/doctor/prescribe/medicines">
                  <Button variant="secondary" size="sm">
                    Manage Medicine List
                  </Button>
                </Link>
              </GlassCard>
            </div>

            {/* Step 3: Write Rx for Patient */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <GlassCard variant="blue" className="space-y-4 lg:col-span-7">
                <div>
                  <Badge tone="blue">3. Write a Prescription</Badge>
                  <h2 className="mt-2 text-lg font-bold text-slate-800">Select an Assigned Patient</h2>
                </div>

                {patients.length === 0 ? (
                  <div className="glass-surface-subtle space-y-3 rounded-2xl p-4">
                    <p className="text-sm text-slate-700">
                      No patients linked yet. Ask your patient to open{' '}
                      <strong>Prescriptions → Connect to Your Doctor</strong> and enter your Doctor ID:
                    </p>
                    <div className="flex items-center gap-2">
                      <span className="rounded-xl bg-white px-3 py-1.5 font-mono text-base font-bold text-sky-800">
                        {doctorId || 'D-xxxxxx'}
                      </span>
                      {doctorId && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            navigator.clipboard?.writeText(doctorId);
                            showToast('Doctor ID copied!', 'success');
                          }}
                          icon={<Copy className="h-3.5 w-3.5" />}
                        >
                          Copy ID
                        </Button>
                      )}
                    </div>
                  </div>
                ) : (
                  <>
                    <Input
                      placeholder="Find a patient by name…"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      leftIcon={<Search className="h-4 w-4" />}
                    />
                    <div className="space-y-2">
                      {matchingPatients.map((p) => (
                        <Link
                          key={p.id}
                          href={`/doctor/prescribe/new?patientId=${encodeURIComponent(
                            p.id,
                          )}&patientName=${encodeURIComponent(p.name)}`}
                          className="glass-surface-subtle flex items-center justify-between rounded-2xl px-4 py-3 transition hover:bg-white"
                        >
                          <div>
                            <p className="text-sm font-bold text-slate-800">{p.name}</p>
                            <p className="text-xs text-slate-500">
                              Age {p.age} · {p.condition}
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-sky-700">
                            Write Rx <ChevronRight className="h-4 w-4" />
                          </span>
                        </Link>
                      ))}
                    </div>
                  </>
                )}
              </GlassCard>

              {/* Recently Issued */}
              <GlassCard className="space-y-4 lg:col-span-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-800">Recently Issued</h2>
                  <Link href="/doctor/prescriptions" className="text-xs font-bold text-sky-700 hover:underline">
                    View all →
                  </Link>
                </div>

                {recentRx.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-400">
                    Prescriptions you issue will appear here.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {recentRx.map((rx) => (
                      <Link
                        key={rx.id}
                        href={`/doctor/prescriptions/${encodeURIComponent(rx.id)}`}
                        className="glass-surface-subtle flex items-center justify-between rounded-2xl px-3.5 py-3 transition hover:bg-white"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-800">
                            {rx.patient?.name || 'Patient'}
                          </p>
                          <p className="text-xs text-slate-500">
                            <span className="font-mono">{rx.rx_number}</span> · {rx.issued_on}
                            {rx.status === 'cancelled' ? ' · Cancelled' : ''}
                          </p>
                        </div>
                        <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                      </Link>
                    ))}
                  </div>
                )}

                {doctorId && (
                  <p className="border-t border-slate-200/70 pt-3 text-center font-mono text-xs text-slate-500">
                    Your Doctor ID: {doctorId}
                  </p>
                )}
              </GlassCard>
            </div>
          </div>
        )}
      </AppShell>
    </RequireRole>
  );
}
