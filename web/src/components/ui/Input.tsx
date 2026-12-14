'use client';

import React from 'react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  leftIcon?: React.ReactNode;
  rightElement?: React.ReactNode;
}

export function Input({
  label,
  error,
  hint,
  leftIcon,
  rightElement,
  className = '',
  id,
  ...props
}: InputProps) {
  const inputId = id || (label ? label.toLowerCase().replace(/[^a-z0-9]+/g, '-') : undefined);

  return (
    <div className="w-full">
      {label && (
        <label htmlFor={inputId} className="mb-1.5 block text-xs font-semibold text-[#293248]">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {leftIcon && (
          <span className="pointer-events-none absolute left-3.5 text-[#727B8D]">{leftIcon}</span>
        )}
        <input
          id={inputId}
          className={`min-h-[42px] w-full rounded-xl border bg-[#FCFDFF] px-3.5 py-2 text-sm text-[#293248] placeholder:text-[#727B8D]/75 transition-colors focus:border-[#7889B9] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#7889B9]/25 disabled:cursor-not-allowed disabled:bg-[#F0F2F8] disabled:opacity-65 ${
            leftIcon ? 'pl-10' : ''
          } ${rightElement ? 'pr-11' : ''} ${
            error ? 'border-[#C37C86] focus:border-[#A84D58] focus:ring-[#A84D58]/20' : 'border-[#E6E9F0]'
          } ${className}`}
          {...props}
        />
        {rightElement && <div className="absolute right-2.5 flex items-center">{rightElement}</div>}
      </div>
      {error ? (
        <p className="mt-1.5 text-xs font-medium text-[#8C3F4A]">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-[#727B8D]">{hint}</p>
      ) : null}
    </div>
  );
}

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export function Textarea({ label, error, hint, className = '', id, ...props }: TextareaProps) {
  const inputId = id || (label ? label.toLowerCase().replace(/[^a-z0-9]+/g, '-') : undefined);
  return (
    <div className="w-full">
      {label && (
        <label htmlFor={inputId} className="mb-1.5 block text-xs font-semibold text-[#293248]">
          {label}
        </label>
      )}
      <textarea
        id={inputId}
        className={`w-full rounded-xl border bg-[#FCFDFF] px-3.5 py-2.5 text-sm text-[#293248] placeholder:text-[#727B8D]/75 transition-colors focus:border-[#7889B9] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#7889B9]/25 ${
          error ? 'border-[#C37C86]' : 'border-[#E6E9F0]'
        } ${className}`}
        {...props}
      />
      {error ? (
        <p className="mt-1.5 text-xs font-medium text-[#8C3F4A]">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-[#727B8D]">{hint}</p>
      ) : null}
    </div>
  );
}
