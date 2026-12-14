'use client';

import React from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'lavender' | 'blue' | 'danger' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANT_MAP: Record<ButtonVariant, string> = {
  primary:
    'bg-teal-500 text-white hover:bg-teal-600 shadow-xs border border-teal-600',
  secondary:
    'bg-card text-slate-800 hover:bg-slate-100 border border-slate-200 shadow-2xs',
  lavender:
    'bg-violet-100 text-violet-800 hover:bg-violet-200 border border-violet-200',
  blue:
    'bg-teal-500 text-white hover:bg-teal-600 shadow-xs border border-teal-600',
  danger:
    'bg-rose-600 text-white hover:bg-rose-600 shadow-xs border border-rose-600',
  ghost:
    'bg-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-800 border border-transparent',
};

const SIZE_MAP: Record<ButtonSize, string> = {
  sm: 'min-h-[36px] px-3.5 py-1.5 text-xs rounded-xl',
  md: 'min-h-[42px] px-4.5 py-2 text-sm rounded-xl',
  lg: 'min-h-[48px] px-6 py-2.5 text-sm rounded-xl',
};

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: React.ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  disabled,
  className = '',
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-55 ${VARIANT_MAP[variant]} ${SIZE_MAP[size]} ${className}`}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
      {children}
    </button>
  );
}
