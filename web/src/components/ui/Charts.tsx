'use client';

import React from 'react';

export interface BarDatum {
  label: string;
  percentage: number;
  taken?: number;
  missed?: number;
  status?: string;
}

function getBarColor(pct: number, status?: string): string {
  if (status === 'no_data') return 'bg-slate-200';
  if (pct >= 85 || status === 'excellent') return 'bg-emerald-600';
  if (pct >= 65 || status === 'good') return 'bg-teal-500';
  if (pct >= 40 || status === 'fair') return 'bg-amber-400';
  if (pct > 0 || status === 'poor') return 'bg-rose-500';
  return 'bg-slate-200';
}

export function AdherenceBarChart({
  data,
  height = 176,
}: {
  data: BarDatum[];
  height?: number;
}) {
  if (!data.length) {
    return (
      <div className="flex h-40 items-center justify-center text-sm text-slate-500">
        No chart data recorded yet.
      </div>
    );
  }

  return (
    <div className="w-full overflow-x-auto">
      <div
        className="flex min-w-[280px] items-end justify-between gap-2 pt-6 pb-1"
        style={{ height }}
      >
        {data.map((d, idx) => {
          const pct = Math.max(0, Math.min(100, Math.round(d.percentage || 0)));
          const barHeight = pct > 0 ? Math.max(10, Math.round((pct / 100) * (height - 54))) : 6;
          return (
            <div
              key={`${d.label}-${idx}`}
              className="group flex flex-1 flex-col items-center justify-end gap-1.5"
              title={`${d.label}: ${pct}%${
                d.taken !== undefined ? ` (${d.taken} taken, ${d.missed ?? 0} missed)` : ''
              }`}
            >
              <span className="text-xs font-medium text-slate-500 transition-colors group-hover:text-slate-800">
                {d.status === 'no_data' ? '—' : `${pct}%`}
              </span>
              <div className="flex w-full max-w-[34px] items-end justify-center rounded-lg bg-slate-100 p-1">
                <div
                  className={`w-full rounded-md transition-all duration-300 ${getBarColor(pct, d.status)}`}
                  style={{ height: `${barHeight}px` }}
                />
              </div>
              <span className="truncate text-xs font-medium text-slate-500">{d.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ProgressRow({
  label,
  percentage,
  tone = 'teal',
  subtitle,
}: {
  label: string;
  percentage: number;
  tone?: 'teal' | 'lavender' | 'blue' | 'amber' | 'rose';
  subtitle?: string;
}) {
  const pct = Math.max(0, Math.min(100, Math.round(percentage || 0)));
  const fill =
    tone === 'lavender'
      ? 'bg-violet-500'
      : tone === 'blue'
        ? 'bg-teal-500'
        : tone === 'amber'
          ? 'bg-amber-500'
          : tone === 'rose'
            ? 'bg-rose-500'
            : 'bg-emerald-600';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-800">{label}</span>
        <span className="font-medium text-slate-500">
          {subtitle ? `${subtitle} · ` : ''}
          {pct}%
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-all duration-300 ${fill}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
