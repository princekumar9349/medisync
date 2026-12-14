'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Plus, Save } from 'lucide-react';
import { rxGetMedicines, rxSaveMedicines } from '@/lib/rxApi';
import { useToast } from '@/context/ToastContext';
import type { RxMedicineInput } from '@/types';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import {
  emptyRxMedicine,
  MedicineFieldsRow,
  validateRxMedicine,
} from '@/components/features/MedicineFieldsRow';
import { GlassCard } from '@/components/ui/GlassCard';
import { Button } from '@/components/ui/Button';

export default function RxMedicinesPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [list, setList] = useState<RxMedicineInput[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    rxGetMedicines()
      .then((res) => {
        const meds = res.medicines || [];
        setList(meds.length ? meds : [emptyRxMedicine()]);
      })
      .catch(() => setList([emptyRxMedicine()]))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    for (const m of list) {
      const problem = validateRxMedicine(m);
      if (problem) {
        showToast(problem, 'warning');
        return;
      }
    }

    setSaving(true);
    try {
      await rxSaveMedicines(
        list.map((m) => ({
          ...m,
          name: m.name.trim(),
          dosage: m.dosage.trim(),
          instructions: m.instructions.trim(),
          duration_days: Number(m.duration_days),
        })),
      );
      showToast('Saved medicine templates updated!', 'success');
      router.push('/doctor/prescribe');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save medicine list.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <RequireRole allowedRoles={['doctor']}>
      <AppShell
        title="My Saved Medicines"
        subtitle="Reusable medicine templates for faster digital prescribing"
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => router.push('/doctor/prescribe')}
            icon={<ArrowLeft className="h-4 w-4" />}
          >
            Rx Hub
          </Button>
        }
      >
        <GlassCard>
          {loading ? (
            <p className="py-8 text-center text-sm text-slate-400">Loading saved medicines…</p>
          ) : (
            <form onSubmit={handleSave} className="space-y-4">
              {list.map((med, i) => (
                <MedicineFieldsRow
                  key={i}
                  index={i}
                  value={med}
                  canRemove={list.length > 0}
                  onChange={(next) =>
                    setList((prev) => prev.map((m, idx) => (idx === i ? next : m)))
                  }
                  onRemove={() => setList((prev) => prev.filter((_, idx) => idx !== i))}
                />
              ))}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setList((p) => [...p, emptyRxMedicine()])}
                  icon={<Plus className="h-4 w-4" />}
                >
                  Add Medicine
                </Button>
                <Button
                  type="submit"
                  variant="blue"
                  loading={saving}
                  icon={<Save className="h-4 w-4" />}
                >
                  Save Medicine List
                </Button>
              </div>
            </form>
          )}
        </GlassCard>
      </AppShell>
    </RequireRole>
  );
}
