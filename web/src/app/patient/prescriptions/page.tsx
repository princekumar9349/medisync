'use client';

import React, { useState } from 'react';
import { Link2 } from 'lucide-react';
import { apiRegisterDoctor } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { RxListContent } from '@/components/features/RxListContent';
import { GlassCard } from '@/components/ui/GlassCard';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export default function PatientPrescriptionsPage() {
  const { showToast } = useToast();
  const [doctorId, setDoctorId] = useState('');
  const [linking, setLinking] = useState(false);

  const handleLinkDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = doctorId.trim().toUpperCase();
    if (!trimmed) {
      showToast('Enter your Doctor ID (e.g. D-123456).', 'warning');
      return;
    }
    setLinking(true);
    try {
      const res = await apiRegisterDoctor(trimmed);
      showToast(res.message || `Connected to Dr. ${res.doctor_name}!`, 'success');
      setDoctorId('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not link doctor.', 'error');
    } finally {
      setLinking(false);
    }
  };

  return (
    <RequireRole allowedRoles={['patient']}>
      <AppShell
        title="My Prescriptions & Doctor"
        subtitle="Digital prescriptions issued by your doctors and doctor linking"
      >
        <div className="space-y-6">
          <GlassCard variant="blue">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-800">Connect to Your Doctor</h2>
                <p className="text-xs text-slate-600">
                  Enter your doctor&apos;s MediSync ID (e.g. D-123456) to link your care account.
                </p>
              </div>
              <form onSubmit={handleLinkDoctor} className="flex w-full max-w-md items-center gap-2">
                <Input
                  placeholder="D-123456"
                  value={doctorId}
                  onChange={(e) => setDoctorId(e.target.value.toUpperCase())}
                  className="font-mono uppercase"
                />
                <Button
                  type="submit"
                  variant="blue"
                  loading={linking}
                  icon={<Link2 className="h-4 w-4" />}
                >
                  Connect
                </Button>
              </form>
            </div>
          </GlassCard>

          <RxListContent role="patient" basePath="/patient/prescriptions" />
        </div>
      </AppShell>
    </RequireRole>
  );
}
