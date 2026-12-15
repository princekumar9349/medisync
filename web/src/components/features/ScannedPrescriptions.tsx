'use client';

import React from 'react';
import { Calendar, ScanLine, ShieldCheck } from 'lucide-react';
import { ScanImage } from './ScanImage';
import { GlassCard } from '@/components/ui/GlassCard';
import { Badge } from '@/components/ui/Badge';
import type { ScannedRx } from '@/types';

const SLOT_LABEL: Record<string, string> = { morning: 'Morning', afternoon: 'Afternoon', night: 'Night' };

/** Scanned prescriptions: the original photo next to the medicines the patient confirmed. */
export function ScannedPrescriptions({ items, title = 'Scanned prescriptions' }: { items: ScannedRx[]; title?: string }) {
  if (items.length === 0) return null;
  return (
    <section className="mt-8 space-y-4">
      <div className="flex items-center gap-2">
        <ScanLine className="h-5 w-5 text-teal-700" />
        <h2 className="text-lg font-bold text-slate-800">{title}</h2>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {items.map((rx) => (
          <GlassCard key={rx.id} className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-800">{rx.condition || 'Scanned prescription'}</h3>
                {rx.created_at && (
                  <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-slate-500">
                    <Calendar className="h-3.5 w-3.5" />
                    {new Date(rx.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
                  </p>
                )}
              </div>
              {rx.verified_by_patient ? (
                <Badge tone="emerald">
                  <ShieldCheck className="mr-1 inline h-3 w-3" />
                  Checked by patient
                </Badge>
              ) : (
                <Badge tone="amber">Not checked</Badge>
              )}
            </div>

            {rx.image_ids.length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                {rx.image_ids.map((id) => (
                  <ScanImage key={id} id={id} className="max-h-72" />
                ))}
              </div>
            )}

            <ul className="space-y-1.5 text-sm">
              {rx.medicines.map((m, i) => (
                <li key={i} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50/80 px-3 py-2">
                  <span className="font-semibold text-slate-800">
                    {m.name}
                    {m.dosage ? <span className="font-normal text-slate-500"> · {m.dosage}</span> : null}
                  </span>
                  <span className="text-xs text-slate-500">
                    {(m.schedule || []).map((s) => SLOT_LABEL[s] || s).join(', ')}
                    {m.duration ? ` · ${m.duration}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          </GlassCard>
        ))}
      </div>
    </section>
  );
}
