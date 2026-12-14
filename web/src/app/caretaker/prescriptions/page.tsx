'use client';

import React from 'react';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { RxListContent } from '@/components/features/RxListContent';

export default function CaretakerPrescriptionsPage() {
  return (
    <RequireRole allowedRoles={['caretaker']}>
      <AppShell
        title="Patient Prescriptions"
        subtitle="Read-only digital prescriptions for the linked patient"
      >
        <RxListContent role="caretaker" basePath="/caretaker/prescriptions" />
      </AppShell>
    </RequireRole>
  );
}
