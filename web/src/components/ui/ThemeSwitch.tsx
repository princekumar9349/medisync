'use client';

import React from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme, type ThemeMode } from '@/context/ThemeContext';

const OPTIONS: Array<{ mode: ThemeMode; label: string; Icon: typeof Sun }> = [
  { mode: 'light', label: 'Light', Icon: Sun },
  { mode: 'dark', label: 'Dark', Icon: Moon },
  { mode: 'system', label: 'Auto', Icon: Monitor },
];

export function ThemeSwitch({ className = '' }: { className?: string }) {
  const { themeMode, setThemeMode } = useTheme();
  return (
    <div role="group" aria-label="Theme" className={`glass-surface-subtle flex gap-0.5 rounded-xl p-1 ${className}`}>
      {OPTIONS.map(({ mode, label, Icon }) => (
        <button
          key={mode}
          type="button"
          onClick={() => setThemeMode(mode)}
          aria-pressed={themeMode === mode}
          className={`flex flex-1 items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-xs font-semibold transition-colors ${
            themeMode === mode ? 'bg-teal-500 text-white' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Icon className="h-3.5 w-3.5" />
          {label}
        </button>
      ))}
    </div>
  );
}
