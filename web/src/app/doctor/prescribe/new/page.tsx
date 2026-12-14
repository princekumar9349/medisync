'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Calendar, FileCheck2, Plus } from 'lucide-react';
import { apiGetDoctorPatients } from '@/lib/api';
import { rxGetMedicines, rxIssue } from '@/lib/rxApi';
import { useToast } from '@/context/ToastContext';
import type { DoctorPatientItem, RxMedicineInput } from '@/types';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import {
  emptyRxMedicine,
  MedicineFieldsRow,
  validateRxMedicine,
} from '@/components/features/MedicineFieldsRow';
import { GlassCard } from '@/components/ui/GlassCard';
import { Button } from '@/components/ui/Button';
import { Input, Textarea } from '@/components/ui/Input';

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function RxComposeInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast, confirm } = useToast();

  const paramPid = searchParams.get('patientId') || '';
  const paramPname = searchParams.get('patientName') || '';

  const [patients, setPatients] = useState<DoctorPatientItem[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState(paramPid);
  const [savedMeds, setSavedMeds] = useState<RxMedicineInput[]>([]);

  const [diagnosis, setDiagnosis] = useState('');
  const [complaints, setComplaints] = useState('');
  const [allergies, setAllergies] = useState('');
  const [vitals, setVitals] = useState({
    blood_pressure: '',
    pulse: '',
    temperature: '',
    weight: '',
    spo2: '',
  });

  const [medicines, setMedicines] = useState<RxMedicineInput[]>([emptyRxMedicine()]);
  const [tests, setTests] = useState('');
  const [advice, setAdvice] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [issuing, setIssuing] = useState(false);

  useEffect(() => {
    Promise.allSettled([apiGetDoctorPatients(), rxGetMedicines()]).then(([pRes, mRes]) => {
      if (pRes.status === 'fulfilled') {
        const list = pRes.value.patients || [];
        setPatients(list);
        if (!paramPid && list[0]?.id) setSelectedPatientId(list[0].id);
      }
      if (mRes.status === 'fulfilled') setSavedMeds(mRes.value.medicines || []);
    });
  }, [paramPid]);

  const activePatientName =
    patients.find((p) => p.id === selectedPatientId)?.name || paramPname || 'Patient';

  const quickAddMedicine = (tpl: RxMedicineInput) => {
    setMedicines((prev) => {
      const hasOnlyBlank = prev.length === 1 && !prev[0].name.trim();
      if (hasOnlyBlank) return [{ ...tpl }];
      return [...prev, { ...tpl }];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatientId) {
      showToast('Please select a patient.', 'warning');
      return;
    }
    if (!diagnosis.trim()) {
      showToast('Enter the diagnosis before issuing.', 'warning');
      return;
    }
    for (const m of medicines) {
      const problem = validateRxMedicine(m);
      if (problem) {
        showToast(problem, 'warning');
        return;
      }
    }

    const ok = await confirm({
      title: `Issue prescription for ${activePatientName}?`,
      message: 'Issued prescriptions cannot be edited afterward (individual medicines can be stopped or the Rx cancelled).',
      confirmLabel: 'Issue Prescription',
    });
    if (!ok) return;

    setIssuing(true);
    try {
      const cleanVitals = Object.fromEntries(
        Object.entries(vitals).filter(([, v]) => v.trim() !== ''),
      );
      const rx = await rxIssue({
        patient_id: selectedPatientId,
        diagnosis: diagnosis.trim(),
        complaints: complaints.trim(),
        allergies: allergies.trim(),
        vitals: cleanVitals,
        medicines: medicines.map((m) => ({
          ...m,
          name: m.name.trim(),
          dosage: m.dosage.trim(),
          instructions: m.instructions.trim(),
          duration_days: Number(m.duration_days),
        })),
        tests: tests.trim(),
        advice: advice.trim(),
        follow_up_date: followUpDate || null,
      });
      showToast(`Prescription ${rx.rx_number} issued!`, 'success');
      router.replace(`/doctor/prescriptions/${encodeURIComponent(rx.id)}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to issue prescription.';
      if (/registration number/i.test(msg)) {
        const goSetup = await confirm({
          title: 'Registration Number Required',
          message: `${msg} Open Prescription Format & Signature setup now?`,
          confirmLabel: 'Set Up Format',
          tone: 'warning',
        });
        if (goSetup) router.push('/doctor/prescribe/template');
      } else {
        showToast(msg, 'error');
      }
    } finally {
      setIssuing(false);
    }
  };

  return (
    <RequireRole allowedRoles={['doctor']}>
      <AppShell
        title="Compose Digital Prescription"
        subtitle={`Patient: ${activePatientName}`}
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => router.push('/doctor/prescribe')}
            icon={<ArrowLeft className="h-4 w-4" />}
          >
            Rx Hub
          </Button>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Patient + Clinical Details */}
          <GlassCard variant="blue" className="space-y-4">
            <h2 className="text-base font-bold text-slate-800">Clinical Details</h2>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Patient *
                </label>
                <select
                  value={selectedPatientId}
                  onChange={(e) => setSelectedPatientId(e.target.value)}
                  className="min-h-[44px] w-full rounded-2xl border border-slate-200/80 bg-white/85 px-4 text-sm text-slate-800"
                >
                  <option value="">Select patient…</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (Age {p.age})
                    </option>
                  ))}
                  {paramPid && !patients.some((p) => p.id === paramPid) && (
                    <option value={paramPid}>{paramPname || paramPid}</option>
                  )}
                </select>
              </div>
              <Input
                label="Diagnosis *"
                placeholder="e.g. Acute Viral Upper Respiratory Infection"
                value={diagnosis}
                onChange={(e) => setDiagnosis(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Textarea
                label="Presenting Complaints"
                rows={2}
                placeholder="e.g. Fever and dry cough since 2 days"
                value={complaints}
                onChange={(e) => setComplaints(e.target.value)}
              />
              <Input
                label="Known Allergies"
                placeholder="e.g. Penicillin, Sulfa drugs"
                value={allergies}
                onChange={(e) => setAllergies(e.target.value)}
              />
            </div>

            <div>
              <span className="mb-2 block text-xs font-semibold text-slate-700">Vitals (Optional)</span>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <Input
                  placeholder="BP (120/80)"
                  value={vitals.blood_pressure}
                  onChange={(e) => setVitals({ ...vitals, blood_pressure: e.target.value })}
                />
                <Input
                  placeholder="Pulse (76)"
                  value={vitals.pulse}
                  onChange={(e) => setVitals({ ...vitals, pulse: e.target.value })}
                />
                <Input
                  placeholder="Temp (98.6°F)"
                  value={vitals.temperature}
                  onChange={(e) => setVitals({ ...vitals, temperature: e.target.value })}
                />
                <Input
                  placeholder="Weight (kg)"
                  value={vitals.weight}
                  onChange={(e) => setVitals({ ...vitals, weight: e.target.value })}
                />
                <Input
                  placeholder="SpO2 (99%)"
                  value={vitals.spo2}
                  onChange={(e) => setVitals({ ...vitals, spo2: e.target.value })}
                />
              </div>
            </div>
          </GlassCard>

          {/* Saved Medicines Quick Picker */}
          {savedMeds.length > 0 && (
            <GlassCard variant="lavender" padding="sm">
              <p className="mb-2 text-xs font-semibold text-violet-800">
                Quick-Add from My Saved Medicines
              </p>
              <div className="flex flex-wrap gap-2">
                {savedMeds.map((tpl, i) => (
                  <button
                    key={`${tpl.name}-${i}`}
                    type="button"
                    onClick={() => quickAddMedicine(tpl)}
                    className="rounded-full border border-violet-200 bg-white/85 px-3.5 py-1.5 text-xs font-semibold text-violet-900 transition hover:bg-violet-100"
                  >
                    + {tpl.name} {tpl.dosage}
                  </button>
                ))}
              </div>
            </GlassCard>
          )}

          {/* Medicines List */}
          <GlassCard className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-800">
                Prescribed Medicines ({medicines.length})
              </h2>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setMedicines((p) => [...p, emptyRxMedicine()])}
                icon={<Plus className="h-4 w-4" />}
              >
                Add Medicine
              </Button>
            </div>

            <div className="space-y-4">
              {medicines.map((med, i) => (
                <MedicineFieldsRow
                  key={i}
                  index={i}
                  value={med}
                  canRemove={medicines.length > 1}
                  onChange={(next) =>
                    setMedicines((prev) => prev.map((m, idx) => (idx === i ? next : m)))
                  }
                  onRemove={() => setMedicines((prev) => prev.filter((_, idx) => idx !== i))}
                />
              ))}
            </div>
          </GlassCard>

          {/* Plan & Follow-up */}
          <GlassCard variant="mint" className="space-y-4">
            <h2 className="text-base font-bold text-slate-800">Investigations, Advice &amp; Follow-up</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Textarea
                label="Tests Advised"
                rows={3}
                placeholder="e.g. CBC, Fasting Blood Sugar"
                value={tests}
                onChange={(e) => setTests(e.target.value)}
              />
              <Textarea
                label="Clinical Advice"
                rows={3}
                placeholder="e.g. Drink plenty of warm fluids and rest"
                value={advice}
                onChange={(e) => setAdvice(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                Follow-up Date (Optional)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-52">
                  <Input
                    type="date"
                    min={addDaysIso(0)}
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                    leftIcon={<Calendar className="h-4 w-4" />}
                  />
                </div>
                {[
                  { label: 'In 3 days', days: 3 },
                  { label: 'In 1 week', days: 7 },
                  { label: 'In 2 weeks', days: 14 },
                  { label: 'In 1 month', days: 30 },
                ].map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => setFollowUpDate(addDaysIso(q.days))}
                    className="rounded-full border border-teal-200 bg-white/85 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50"
                  >
                    {q.label}
                  </button>
                ))}
                {followUpDate && (
                  <button
                    type="button"
                    onClick={() => setFollowUpDate('')}
                    className="text-xs font-semibold text-slate-500 hover:text-rose-600"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button
                type="submit"
                variant="blue"
                size="lg"
                loading={issuing}
                icon={<FileCheck2 className="h-5 w-5" />}
              >
                Issue Digital Prescription
              </Button>
            </div>
          </GlassCard>
        </form>
      </AppShell>
    </RequireRole>
  );
}

export default function DoctorRxComposePage() {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <RxComposeInner />
    </Suspense>
  );
}
