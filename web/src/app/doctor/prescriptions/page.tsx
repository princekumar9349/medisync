'use client';

import React from 'react';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { RxListContent } from '@/components/features/RxListContent';

export default function DoctorPrescriptionsPage() {
  return (
    <RequireRole allowedRoles={['doctor']}>
      <AppShell title="All Issued Prescriptions" subtitle="View, print, share, or cancel digital prescriptions">
        <RxListContent role="doctor" basePath="/doctor/prescriptions" />
      </AppShell>
    </RequireRole>
  );
}
