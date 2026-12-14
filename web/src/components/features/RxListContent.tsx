'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Calendar, ChevronRight, FilePlus2, FileText, RefreshCw } from 'lucide-react';
import { rxList } from '@/lib/rxApi';
import type { DigitalRx, UserRole } from '@/types';
import { GlassCard } from '@/components/ui/GlassCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ListSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';

export function RxListContent({
  role,
  patientId,
  patientName,
  basePath,
}: {
  role: UserRole;
  patientId?: string;
  patientName?: string;
  basePath: string;
}) {
  const [items, setItems] = useState<DigitalRx[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchItems = useCallback(async () => {
    try {
      const res = await rxList(patientId);
      setItems(res.prescriptions || []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load prescriptions.');
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  const load = useCallback(async () => {
    setLoading(true);
    await fetchItems();
  }, [fetchItems]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchItems());
  }, [fetchItems]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-800">
            {patientName ? `Prescriptions · ${patientName}` : 'Digital Prescriptions'}
          </h2>
          <p className="text-sm text-slate-500">
            Official signed prescriptions synced with your medication schedule.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={load} icon={<RefreshCw className="h-3.5 w-3.5" />}>
            Refresh
          </Button>
          {role === 'doctor' && (
            <Link
              href={
                patientId
                  ? `/doctor/prescribe/new?patientId=${encodeURIComponent(patientId)}&patientName=${encodeURIComponent(patientName || '')}`
                  : '/doctor/prescribe/new'
              }
            >
              <Button size="sm" icon={<FilePlus2 className="h-4 w-4" />}>
                Write New Rx
              </Button>
            </Link>
          )}
        </div>
      </div>

      {loading ? (
        <ListSkeleton rows={4} />
      ) : error ? (
        <EmptyState
          icon={<FileText className="h-6 w-6" />}
          title="Could not load prescriptions"
          description={error}
          actionLabel="Retry"
          onAction={load}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-6 w-6" />}
          title="No prescriptions issued yet"
          description={
            role === 'doctor'
              ? 'Use the Prescription Builder to issue a signed digital prescription.'
              : 'Digital prescriptions issued by your doctor will appear here.'
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {items.map((rx) => (
            <Link key={rx.id} href={`${basePath}/${encodeURIComponent(rx.id)}`}>
              <GlassCard interactive className="flex h-full flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-teal-700">{rx.rx_number}</span>
                      <Badge tone={rx.status === 'cancelled' ? 'rose' : 'emerald'}>
                        {rx.status === 'cancelled' ? 'Cancelled' : 'Active'}
                      </Badge>
                    </div>
                    <h3 className="mt-1.5 text-base font-bold text-slate-800">{rx.diagnosis}</h3>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/60 pt-3 text-xs text-slate-500">
                  <span>
                    {role === 'doctor' ? rx.patient?.name : `Dr. ${rx.doctor?.name}`} ·{' '}
                    {rx.medicines?.length || 0} medicine(s)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    {rx.issued_on}
                  </span>
                </div>
              </GlassCard>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
