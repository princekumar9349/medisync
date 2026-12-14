'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { BadgeCheck, Clock, Link2, MapPin, MessageSquare, Stethoscope } from 'lucide-react';
import { apiGetMyDoctors, apiRegisterDoctor } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import type { LinkedDoctor } from '@/types';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { GlassCard } from '@/components/ui/GlassCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { ListSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';

export default function MyDoctorPage() {
  const { showToast } = useToast();
  const [doctors, setDoctors] = useState<LinkedDoctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [doctorId, setDoctorId] = useState('');
  const [linking, setLinking] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiGetMyDoctors();
      setDoctors(res.doctors || []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your doctors.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    // Doctor IDs look like D-123456; accept the digits alone too.
    const typed = doctorId.trim().toUpperCase().replace(/\s/g, '');
    const code = /^\d+$/.test(typed) ? `D-${typed}` : typed;
    if (!code) {
      showToast('Enter your Doctor ID (for example D-123456).', 'warning');
      return;
    }
    setLinking(true);
    try {
      const res = await apiRegisterDoctor(code);
      showToast(res.message || `Connected to Dr. ${res.doctor_name}.`, 'success');
      setDoctorId('');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not connect to the doctor.', 'error');
    } finally {
      setLinking(false);
    }
  };

  return (
    <RequireRole allowedRoles={['patient']}>
      <AppShell title="My Doctor" subtitle="Connect with your doctor to share your medicines and chat">
        <div className="space-y-6">
          <GlassCard variant="blue" className="space-y-3">
            <h2 className="text-base font-bold text-slate-800">Add your doctor</h2>
            <p className="text-sm text-slate-600">
              Ask your doctor for their MediSync Doctor ID and type it below.
            </p>
            <form onSubmit={handleConnect} className="flex w-full max-w-md items-end gap-2">
              <Input
                label="Doctor ID"
                placeholder="D-123456"
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value.toUpperCase())}
                className="font-mono uppercase"
              />
              <Button type="submit" variant="blue" loading={linking} icon={<Link2 className="h-4 w-4" />}>
                Connect
              </Button>
            </form>
          </GlassCard>

          {loading ? (
            <ListSkeleton rows={2} />
          ) : error ? (
            <EmptyState
              icon={<Stethoscope className="h-6 w-6" />}
              title="Could not load your doctors"
              description={error}
              actionLabel="Retry"
              onAction={load}
            />
          ) : doctors.length === 0 ? (
            <EmptyState
              icon={<Stethoscope className="h-6 w-6" />}
              title="No doctor connected yet"
              description="Once you connect, your doctor can see your medicines and adherence, send prescriptions and chat with you."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {doctors.map((doc) => (
                <GlassCard key={doc.id} className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-800">Dr. {doc.name}</h3>
                      <p className="text-sm text-slate-600">{doc.specialization}</p>
                      <p className="font-mono text-xs text-slate-500">{doc.doctor_code}</p>
                    </div>
                    {doc.verified && (
                      <Badge tone="emerald">
                        <BadgeCheck className="mr-1 inline h-3.5 w-3.5" />
                        Verified
                      </Badge>
                    )}
                  </div>
                  {(doc.clinic_name || doc.clinic_address) && (
                    <p className="flex items-start gap-2 text-xs text-slate-600">
                      <MapPin className="h-4 w-4 shrink-0" />
                      {[doc.clinic_name, doc.clinic_address].filter(Boolean).join(', ')}
                    </p>
                  )}
                  {doc.consultation_timings && (
                    <p className="flex items-center gap-2 text-xs text-slate-600">
                      <Clock className="h-4 w-4 shrink-0" />
                      {doc.consultation_timings}
                    </p>
                  )}
                  <Link href="/patient/chat?tab=doctor">
                    <Button size="sm" icon={<MessageSquare className="h-4 w-4" />}>
                      Message doctor
                    </Button>
                  </Link>
                </GlassCard>
              ))}
            </div>
          )}
        </div>
      </AppShell>
    </RequireRole>
  );
}
