'use client';

import React from 'react';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { RxListContent } from '@/components/features/RxListContent';

export default function PatientPrescriptionsPage() {
  return (
    <RequireRole allowedRoles={['patient']}>
      <AppShell title="My Prescriptions" subtitle="Digital prescriptions issued by your doctors">
        <RxListContent role="patient" basePath="/patient/prescriptions" />
      </AppShell>
    </RequireRole>
  );
}
