'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Copy, FileText, Save, Stethoscope } from 'lucide-react';
import { apiGetDoctorProfile, apiUpdateDoctorProfile } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { GlassCard } from '@/components/ui/GlassCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

const STATUS_OPTIONS = [
  { id: 'available', label: 'Available', tone: 'emerald' },
  { id: 'busy', label: 'Busy', tone: 'amber' },
  { id: 'emergency_only', label: 'Emergency Only', tone: 'rose' },
  { id: 'offline', label: 'Offline', tone: 'slate' },
] as const;

export default function DoctorProfilePage() {
  const { user, refreshUser, logout } = useAuth();
  const { showToast, confirm } = useToast();
  const router = useRouter();

  const [form, setForm] = useState({
    specialization: '',
    clinic_name: '',
    clinic_address: '',
    consultation_timings: '',
    availability_status: 'available',
    emergency_available: true,
  });
  const [doctorId, setDoctorId] = useState(user?.patient_id || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiGetDoctorProfile()
      .then((prof) => {
        if (prof.patient_id) setDoctorId(prof.patient_id);
        setForm({
          specialization: prof.specialization || '',
          clinic_name: prof.clinic_name || '',
          clinic_address: prof.clinic_address || '',
          consultation_timings: prof.consultation_timings || '',
          availability_status: prof.availability_status || 'available',
          emergency_available: prof.emergency_available !== false,
        });
      })
      .catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiUpdateDoctorProfile(form);
      await refreshUser();
      showToast('Doctor profile updated!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    const ok = await confirm({
      title: 'Sign out?',
      message: 'Sign out from your doctor portal session.',
      confirmLabel: 'Sign Out',
      tone: 'danger',
    });
    if (ok) {
      logout();
      router.replace('/login');
    }
  };

  return (
    <RequireRole allowedRoles={['doctor']}>
      <AppShell title="Doctor Profile & Availability" subtitle={`Dr. ${user?.name || ''}`}>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Identity & Status */}
          <GlassCard variant="blue" className="space-y-5 lg:col-span-5">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-700 text-xl font-bold text-white">
                <Stethoscope className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-800">Dr. {user?.name}</h2>
                <p className="text-xs text-slate-500">{user?.email}</p>
              </div>
            </div>

            {doctorId && (
              <div className="glass-surface-subtle flex items-center justify-between rounded-2xl p-3.5">
                <div>
                  <p className="text-xs font-medium text-slate-500">Doctor ID</p>
                  <p className="font-mono text-base font-bold text-sky-800">{doctorId}</p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    navigator.clipboard?.writeText(doctorId);
                    showToast('Doctor ID copied!', 'success');
                  }}
                  icon={<Copy className="h-3.5 w-3.5" />}
                >
                  Copy
                </Button>
              </div>
            )}

            <div>
              <span className="mb-2 block text-xs font-semibold text-slate-700">
                Availability Status
              </span>
              <div className="grid grid-cols-2 gap-2">
                {STATUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setForm({ ...form, availability_status: opt.id })}
                    className={`rounded-2xl border px-3 py-2.5 text-xs font-bold transition ${
                      form.availability_status === opt.id
                        ? 'border-sky-600 bg-sky-700 text-white shadow-xs'
                        : 'border-slate-200 bg-white/80 text-slate-600 hover:bg-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="glass-surface-subtle flex cursor-pointer items-center justify-between rounded-2xl px-4 py-3 text-sm">
              <span className="font-semibold text-slate-800">Emergency Available</span>
              <input
                type="checkbox"
                checked={form.emergency_available}
                onChange={(e) => setForm({ ...form, emergency_available: e.target.checked })}
                className="h-4 w-4 accent-sky-700"
              />
            </label>

            <div className="flex flex-wrap gap-2.5 pt-2">
              <Link href="/doctor/prescribe/template" className="flex-1">
                <Button
                  variant="secondary"
                  className="w-full"
                  icon={<FileText className="h-4 w-4" />}
                >
                  Letterhead &amp; Signature
                </Button>
              </Link>
              <Button variant="danger" onClick={handleSignOut}>
                Sign Out
              </Button>
            </div>
          </GlassCard>

          {/* Right Professional Details */}
          <GlassCard className="lg:col-span-7">
            <form onSubmit={handleSave} className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-800">Professional Details</h2>
                <Badge tone="blue">{form.availability_status.replace('_', ' ').toUpperCase()}</Badge>
              </div>

              <Input
                label="Specialization"
                placeholder="e.g. Internal Medicine, Cardiology"
                value={form.specialization}
                onChange={(e) => setForm({ ...form, specialization: e.target.value })}
              />
              <Input
                label="Clinic Name"
                placeholder="e.g. MedCare Heart & Diabetes Center"
                value={form.clinic_name}
                onChange={(e) => setForm({ ...form, clinic_name: e.target.value })}
              />
              <Input
                label="Clinic Address"
                placeholder="Full clinic address"
                value={form.clinic_address}
                onChange={(e) => setForm({ ...form, clinic_address: e.target.value })}
              />
              <Input
                label="Consultation Timings"
                placeholder="e.g. Mon–Sat, 10:00 AM – 6:00 PM"
                value={form.consultation_timings}
                onChange={(e) => setForm({ ...form, consultation_timings: e.target.value })}
              />

              <Button
                type="submit"
                variant="blue"
                size="lg"
                loading={saving}
                icon={<Save className="h-4 w-4" />}
                className="w-full"
              >
                Save Doctor Profile
              </Button>
            </form>
          </GlassCard>
        </div>
      </AppShell>
    </RequireRole>
  );
}
