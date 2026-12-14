'use client';

import React from 'react';

interface AdherenceRingProps {
  percentage: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
}

export function AdherenceRing({
  percentage,
  size = 132,
  strokeWidth = 11,
  label = 'Adherence',
}: AdherenceRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percentage || 0)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const strokeColor =
    clamped >= 80
      ? 'var(--color-emerald-500)'
      : clamped >= 60
        ? 'var(--color-teal-500)'
        : clamped >= 40
          ? 'var(--color-amber-500)'
          : 'var(--color-rose-500)';

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--color-slate-200)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-500 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-2xl font-bold tracking-tight text-slate-800">{clamped}%</span>
        <span className="text-xs font-medium text-slate-500">{label}</span>
      </div>
    </div>
  );
}
