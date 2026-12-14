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
  mint: 'border border-[#D3E4D8] bg-[#E7F1EA]/70 shadow-[var(--shadow-soft)]',
  lavender: 'border border-[#DBD6EE] bg-[#EAE7F8]/70 shadow-[var(--shadow-soft)]',
  blue: 'border border-[#D3DFEE] bg-[#E5EDF8]/70 shadow-[var(--shadow-soft)]',
  peach: 'border border-[#E6DEC9] bg-[#F7F2E9]/85 shadow-[var(--shadow-soft)]',
  rose: 'border border-[#E7CDD1] bg-[#F8ECEE]/80 shadow-[var(--shadow-soft)]',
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
          ? 'cursor-pointer hover:-translate-y-0.5 hover:border-[#7889B9]/45 hover:shadow-md'
          : ''
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
