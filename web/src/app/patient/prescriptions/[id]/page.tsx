'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { RxViewContent } from '@/components/features/RxViewContent';

export default function PatientRxDetailPage() {
  const params = useParams<{ id: string }>();
  return (
    <RequireRole allowedRoles={['patient']}>
      <AppShell title="Digital Prescription" subtitle="Signed clinical prescription">
        <RxViewContent rxId={params.id} role="patient" backHref="/patient/prescriptions" />
      </AppShell>
    </RequireRole>
  );
}
