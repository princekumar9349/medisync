import React from 'react';

export type BadgeTone =
  | 'mint'
  | 'emerald'
  | 'lavender'
  | 'blue'
  | 'peach'
  | 'amber'
  | 'rose'
  | 'slate';

const TONE_MAP: Record<BadgeTone, string> = {
  mint: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  emerald: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  lavender: 'bg-violet-100 text-violet-800 border-violet-200',
  blue: 'bg-teal-100 text-sky-800 border-sky-200',
  peach: 'bg-amber-100 text-amber-800 border-amber-200',
  amber: 'bg-amber-100 text-amber-800 border-amber-200',
  rose: 'bg-amber-100 text-rose-700 border-rose-200',
  slate: 'bg-slate-100 text-teal-800 border-slate-200',
};

export function Badge({
  tone = 'slate',
  className = '',
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${TONE_MAP[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
