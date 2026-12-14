'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { RxViewContent } from '@/components/features/RxViewContent';

export default function DoctorRxDetailPage() {
  const params = useParams<{ id: string }>();
  return (
    <RequireRole allowedRoles={['doctor']}>
      <AppShell title="Prescription Details" subtitle="Doctor Rx management & PDF export">
        <RxViewContent rxId={params.id} role="doctor" backHref="/doctor/prescriptions" />
      </AppShell>
    </RequireRole>
  );
}
