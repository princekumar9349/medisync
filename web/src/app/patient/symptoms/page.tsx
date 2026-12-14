'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Thermometer } from 'lucide-react';
import { apiReportSymptom } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { GlassCard } from '@/components/ui/GlassCard';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Input';

const CONTEXTS = ['Before Medicine', 'After Medicine', 'Random', 'Constantly'] as const;

export default function SymptomReportPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [symptom, setSymptom] = useState('');
  const [severity, setSeverity] = useState(1);
  const [timeContext, setTimeContext] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!symptom.trim()) {
      showToast('Please describe your symptom.', 'warning');
      return;
    }

    setSaving(true);
    try {
      await apiReportSymptom(symptom.trim(), severity, timeContext || 'Unknown');
      showToast('Symptom reported to your care record.', 'success');
      setSymptom('');
      setSeverity(1);
      setTimeContext('');
      router.push('/patient');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not submit symptom.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <RequireRole allowedRoles={['patient']}>
      <AppShell
        title="Report a Symptom"
        subtitle="High-severity symptoms (4–5) surface automatically on your doctor's alerts dashboard"
      >
        <div className="mx-auto max-w-2xl">
          <GlassCard variant="strong" padding="lg">
            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
                <Thermometer className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-800">How are you feeling?</h2>
                <p className="text-xs text-slate-500">
                  Be specific about dizziness, nausea, rash, headache, or timing after medication.
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
              <Textarea
                label="Symptom Description *"
                rows={4}
                placeholder="e.g. Mild dizziness about 30 minutes after taking morning blood pressure tablet"
                value={symptom}
                onChange={(e) => setSymptom(e.target.value)}
              />

              <div>
                <span className="mb-2 block text-xs font-semibold text-slate-700">
                  Severity (1 = Mild, 5 = Severe)
                </span>
                <div className="grid grid-cols-5 gap-2.5">
                  {[1, 2, 3, 4, 5].map((lvl) => {
                    const active = severity === lvl;
                    const severe = lvl >= 4;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setSeverity(lvl)}
                        className={`flex min-h-[52px] flex-col items-center justify-center rounded-2xl border text-sm font-bold transition ${
                          active
                            ? severe
                              ? 'border-rose-600 bg-rose-600 text-white shadow-sm'
                              : 'border-amber-500 bg-amber-500 text-white shadow-sm'
                            : 'border-slate-200/80 bg-white/80 text-slate-700 hover:bg-white'
                        }`}
                      >
                        <span>{lvl}</span>
                        <span className="text-xs font-medium opacity-85">
                          {lvl === 1 ? 'Mild' : lvl === 3 ? 'Mod' : lvl === 5 ? 'Severe' : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="mb-2 block text-xs font-semibold text-slate-700">
                  When did it happen?
                </span>
                <div className="flex flex-wrap gap-2">
                  {CONTEXTS.map((ctx) => {
                    const active = timeContext === ctx;
                    return (
                      <button
                        key={ctx}
                        type="button"
                        onClick={() => setTimeContext(active ? '' : ctx)}
                        className={`rounded-full border px-4 py-2 text-xs font-semibold transition ${
                          active
                            ? 'border-teal-600 bg-teal-600 text-white'
                            : 'border-slate-200/80 bg-white/80 text-slate-600 hover:bg-white'
                        }`}
                      >
                        {ctx}
                      </button>
                    );
                  })}
                </div>
              </div>

              <Button
                type="submit"
                loading={saving}
                size="lg"
                className="w-full"
                icon={<CheckCircle2 className="h-4 w-4" />}
              >
                Submit Symptom Report
              </Button>
            </form>
          </GlassCard>
        </div>
      </AppShell>
    </RequireRole>
  );
}
