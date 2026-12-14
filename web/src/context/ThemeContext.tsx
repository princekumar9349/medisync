'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

interface UIPrefs {
  isElderlyMode: boolean;
  isHighContrast: boolean;
  voiceOutput: boolean;
  language: 'EN' | 'HI';
}

interface ThemeContextValue extends UIPrefs {
  setElderlyMode: (val: boolean) => void;
  setHighContrast: (val: boolean) => void;
  setVoiceOutput: (val: boolean) => void;
  setLanguage: (lang: 'EN' | 'HI') => void;
  toggleElderlyMode: () => void;
  toggleHighContrast: () => void;
}

const PREFS_KEY = 'medisync-web-ui-prefs';

const DEFAULT_PREFS: UIPrefs = {
  isElderlyMode: false,
  isHighContrast: false,
  voiceOutput: false,
  language: 'EN',
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<UIPrefs>(DEFAULT_PREFS);

  useEffect(() => {
    Promise.resolve().then(() => {
      try {
        const raw = window.localStorage.getItem(PREFS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<UIPrefs>;
          setPrefs({
            isElderlyMode: Boolean(parsed.isElderlyMode),
            isHighContrast: Boolean(parsed.isHighContrast),
            voiceOutput: Boolean(parsed.voiceOutput),
            language: parsed.language === 'HI' ? 'HI' : 'EN',
          });
        }
      } catch {
        // ignore storage errors
      }
    });
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-elderly', prefs.isElderlyMode ? 'true' : 'false');
    document.documentElement.setAttribute('data-contrast', prefs.isHighContrast ? 'high' : 'normal');
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }, [prefs]);

  const value: ThemeContextValue = {
    ...prefs,
    setElderlyMode: (val) => setPrefs((p) => ({ ...p, isElderlyMode: val })),
    setHighContrast: (val) => setPrefs((p) => ({ ...p, isHighContrast: val })),
    setVoiceOutput: (val) => setPrefs((p) => ({ ...p, voiceOutput: val })),
    setLanguage: (lang) => setPrefs((p) => ({ ...p, language: lang })),
    toggleElderlyMode: () => setPrefs((p) => ({ ...p, isElderlyMode: !p.isElderlyMode })),
    toggleHighContrast: () => setPrefs((p) => ({ ...p, isHighContrast: !p.isHighContrast })),
  };

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
