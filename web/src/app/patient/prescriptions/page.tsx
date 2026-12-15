'use client';

import React, { useEffect, useState } from 'react';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { RxListContent } from '@/components/features/RxListContent';
import { ScannedPrescriptions } from '@/components/features/ScannedPrescriptions';
import { apiGetPrescriptions } from '@/lib/api';
import type { ScannedRx } from '@/types';

export default function PatientPrescriptionsPage() {
  const [scans, setScans] = useState<ScannedRx[]>([]);

  useEffect(() => {
    apiGetPrescriptions(100, 0)
      .then((res) =>
        setScans(
          res.prescriptions
            .filter((rx) => rx.source === 'scan')
            .map((rx) => ({
              id: rx.id || (rx as unknown as { _id?: string })._id || '',
              created_at: rx.created_at,
              condition: rx.possible_condition,
              image_ids: rx.image_ids || [],
              verified_by_patient: rx.verified_by_patient,
              medicines: rx.medicines.map((m) => ({
                name: m.name,
                dosage: m.dosage,
                schedule: (['morning', 'afternoon', 'night'] as const).filter((s) => m[s]),
                duration: m.duration,
              })),
            })),
        ),
      )
      .catch(() => setScans([]));
  }, []);

  return (
    <RequireRole allowedRoles={['patient']}>
      <AppShell title="My Prescriptions" subtitle="Prescriptions from your doctors and the ones you scanned">
        <RxListContent role="patient" basePath="/patient/prescriptions" />
        <ScannedPrescriptions items={scans} title="Prescriptions I scanned" />
      </AppShell>
    </RequireRole>
  );
}
