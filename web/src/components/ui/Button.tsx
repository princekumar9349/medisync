'use client';

import React from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'lavender' | 'blue' | 'danger' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANT_MAP: Record<ButtonVariant, string> = {
  primary:
    'bg-[#7889B9] text-white hover:bg-[#6475A6] shadow-xs border border-[#6C7EAE]',
  secondary:
    'bg-[#FCFDFF] text-[#293248] hover:bg-[#F0F2F8] border border-[#E6E9F0] shadow-2xs',
  lavender:
    'bg-[#EAE7F8] text-[#3D3666] hover:bg-[#DFDAF3] border border-[#D4CEE9]',
  blue:
    'bg-[#7889B9] text-white hover:bg-[#6475A6] shadow-xs border border-[#6C7EAE]',
  danger:
    'bg-[#A84D58] text-white hover:bg-[#913F49] shadow-xs border border-[#9C444F]',
  ghost:
    'bg-transparent text-[#5A6477] hover:bg-[#F0F2F8] hover:text-[#293248] border border-transparent',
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
      className={`inline-flex items-center justify-center gap-2 font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7889B9]/60 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-55 ${VARIANT_MAP[variant]} ${SIZE_MAP[size]} ${className}`}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
      {children}
    </button>
  );
}
