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
  if (status === 'no_data') return 'bg-[#E6E9F0]';
  if (pct >= 85 || status === 'excellent') return 'bg-[#5B8C6E]';
  if (pct >= 65 || status === 'good') return 'bg-[#7889B9]';
  if (pct >= 40 || status === 'fair') return 'bg-[#C7A77B]';
  if (pct > 0 || status === 'poor') return 'bg-[#B8656F]';
  return 'bg-[#E6E9F0]';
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
      <div className="flex h-40 items-center justify-center text-sm text-[#727B8D]">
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
              <span className="text-xs font-medium text-[#727B8D] transition-colors group-hover:text-[#293248]">
                {d.status === 'no_data' ? '—' : `${pct}%`}
              </span>
              <div className="flex w-full max-w-[34px] items-end justify-center rounded-lg bg-[#F0F2F8] p-1">
                <div
                  className={`w-full rounded-md transition-all duration-300 ${getBarColor(pct, d.status)}`}
                  style={{ height: `${barHeight}px` }}
                />
              </div>
              <span className="truncate text-xs font-medium text-[#727B8D]">{d.label}</span>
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
      ? 'bg-[#877EC2]'
      : tone === 'blue'
        ? 'bg-[#7889B9]'
        : tone === 'amber'
          ? 'bg-[#C49F6E]'
          : tone === 'rose'
            ? 'bg-[#B8656F]'
            : 'bg-[#5B8C6E]';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-[#293248]">{label}</span>
        <span className="font-medium text-[#727B8D]">
          {subtitle ? `${subtitle} · ` : ''}
          {pct}%
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-[#F0F2F8]">
        <div
          className={`h-full rounded-full transition-all duration-300 ${fill}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
