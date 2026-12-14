'use client';

import React, { createContext, useContext, useEffect, useRef, useState } from 'react';

interface UIPrefs {
  isElderlyMode: boolean;
  isHighContrast: boolean;
  voiceOutput: boolean;
  language: 'EN' | 'HI';
}

export type ThemeMode = 'light' | 'dark' | 'system';

interface ThemeContextValue extends UIPrefs {
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  setElderlyMode: (val: boolean) => void;
  setHighContrast: (val: boolean) => void;
  setVoiceOutput: (val: boolean) => void;
  setLanguage: (lang: 'EN' | 'HI') => void;
  toggleElderlyMode: () => void;
  toggleHighContrast: () => void;
}

const PREFS_KEY = 'medisync-web-ui-prefs';
const THEME_KEY = 'medisync-theme';

const DEFAULT_PREFS: UIPrefs = {
  isElderlyMode: false,
  isHighContrast: false,
  voiceOutput: false,
  language: 'EN',
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<UIPrefs>(DEFAULT_PREFS);
  const [themeMode, setThemeModeState] = useState<ThemeMode>('system');
  // Saving before loading would overwrite the stored preferences with the defaults.
  const loaded = useRef(false);

  useEffect(() => {
    Promise.resolve().then(() => {
      try {
        const mode = window.localStorage.getItem(THEME_KEY);
        if (mode === 'light' || mode === 'dark') setThemeModeState(mode);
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
      loaded.current = true;
    });
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-elderly', prefs.isElderlyMode ? 'true' : 'false');
    document.documentElement.setAttribute('data-contrast', prefs.isHighContrast ? 'high' : 'normal');
    if (!loaded.current) return;
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }, [prefs]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const stored = window.localStorage.getItem(THEME_KEY) || 'system';
      const dark = stored === 'dark' || (stored === 'system' && media.matches);
      document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [themeMode]);

  const setThemeMode = (mode: ThemeMode) => {
    try {
      window.localStorage.setItem(THEME_KEY, mode);
    } catch {
      // ignore
    }
    setThemeModeState(mode);
  };

  const value: ThemeContextValue = {
    ...prefs,
    themeMode,
    setThemeMode,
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
