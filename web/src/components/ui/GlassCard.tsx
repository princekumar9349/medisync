'use client';

import React from 'react';

export type GlassVariant =
  | 'default'
  | 'strong'
  | 'subtle'
  | 'mint'
  | 'lavender'
  | 'blue'
  | 'peach'
  | 'rose';

const VARIANT_CLASSES: Record<GlassVariant, string> = {
  default: 'surface-card',
  strong: 'glass-surface-strong',
  subtle: 'glass-surface-subtle',
  mint: 'border border-emerald-200 bg-emerald-100/70 shadow-[var(--shadow-soft)]',
  lavender: 'border border-violet-200 bg-violet-100/70 shadow-[var(--shadow-soft)]',
  blue: 'border border-teal-200 bg-teal-100/70 shadow-[var(--shadow-soft)]',
  peach: 'border border-amber-200 bg-amber-100/85 shadow-[var(--shadow-soft)]',
  rose: 'border border-rose-200 bg-amber-100/80 shadow-[var(--shadow-soft)]',
};

interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: GlassVariant;
  interactive?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

export function GlassCard({
  variant = 'default',
  interactive = false,
  padding = 'md',
  className = '',
  children,
  ...props
}: GlassCardProps) {
  const padClass =
    padding === 'none'
      ? ''
      : padding === 'sm'
        ? 'p-4 sm:p-5'
        : padding === 'lg'
          ? 'p-6 sm:p-8'
          : 'p-5 sm:p-6';

  return (
    <div
      className={`rounded-2xl transition-all duration-150 ${VARIANT_CLASSES[variant]} ${padClass} ${
        interactive
          ? 'cursor-pointer hover:-translate-y-0.5 hover:border-teal-500/45 hover:shadow-md'
          : ''
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
