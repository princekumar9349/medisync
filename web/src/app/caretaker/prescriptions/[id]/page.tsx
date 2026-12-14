'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { RxViewContent } from '@/components/features/RxViewContent';

export default function CaretakerRxDetailPage() {
  const params = useParams<{ id: string }>();
  return (
    <RequireRole allowedRoles={['caretaker']}>
      <AppShell title="Prescription Details" subtitle="Read-only caregiver view">
        <RxViewContent rxId={params.id} role="caretaker" backHref="/caretaker/prescriptions" />
      </AppShell>
    </RequireRole>
  );
}
