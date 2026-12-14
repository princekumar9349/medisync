'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  apiGetDoctorProfile,
  apiGetMe,
  clearAuthStorage,
  getCaretakerCtx,
  getStoredUser,
  getToken,
  getUiRole,
  saveUiRole,
  setGlobalLogoutHandler,
  setStoredUser,
  ApiError,
} from '@/lib/api';
import type { CaretakerContext, UserProfile, UserRole } from '@/types';

interface AuthContextValue {
  user: UserProfile | null;
  caretakerCtx: CaretakerContext | null;
  isLoggedIn: boolean;
  loading: boolean;
  login: (profile: UserProfile, uiRole?: UserRole) => void;
  refreshUser: () => Promise<UserProfile | null>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const CARETAKER_INACTIVITY_MS = 5 * 60 * 1000;

function isAuthError(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 401 || err.status === 403);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<UserProfile | null>(null);
  const [caretakerCtx, setCaretakerCtxState] = useState<CaretakerContext | null>(null);
  const [loading, setLoading] = useState(true);
  const loggingOutRef = useRef(false);

  const doLogout = useCallback(() => {
    if (loggingOutRef.current) return;
    loggingOutRef.current = true;
    try {
      clearAuthStorage();
      setUserState(null);
      setCaretakerCtxState(null);
    } finally {
      loggingOutRef.current = false;
    }
  }, []);

  const refreshUser = useCallback(async (): Promise<UserProfile | null> => {
    const token = getToken();
    if (!token) return null;

    const storedRole = getUiRole();
    const ctx = getCaretakerCtx();

    if (storedRole === 'caretaker' && ctx) {
      try {
        const profile = await apiGetMe();
        const merged: UserProfile = {
          ...profile,
          name: `Caretaker (${ctx.patient_name || profile.name})`,
          role: 'caretaker',
          linked_patient_id: ctx.linked_patient_id,
          patient_name: ctx.patient_name || profile.name,
          caretaker_name: ctx.caretaker_name,
          relationship: ctx.relationship,
        };
        setStoredUser(merged);
        setUserState(merged);
        setCaretakerCtxState(ctx);
        return merged;
      } catch (err) {
        if (isAuthError(err)) throw err;
        const cached = getStoredUser();
        setUserState(cached);
        setCaretakerCtxState(ctx);
        return cached;
      }
    }

    const profile = await apiGetMe();
    // The account's own role decides the portal, never what was picked on the sign-in screen.
    const effectiveRole: UserRole = profile.role === 'doctor' ? 'doctor' : 'patient';
    saveUiRole(effectiveRole);

    let merged: UserProfile = { ...profile, role: effectiveRole };
    if (effectiveRole === 'doctor') {
      try {
        const docProfile = await apiGetDoctorProfile();
        merged = { ...merged, ...docProfile, role: 'doctor' };
      } catch {
        // fallback to /me
      }
    }
    setStoredUser(merged);
    setUserState(merged);
    return merged;
  }, []);

  useEffect(() => {
    setGlobalLogoutHandler(doLogout);

    async function bootstrap() {
      try {
        const token = getToken();
        if (!token) {
          setLoading(false);
          return;
        }
        await refreshUser();
      } catch (err) {
        if (isAuthError(err)) {
          doLogout();
        } else {
          // Offline or server busy: keep the saved session instead of signing the user out.
          setUserState(getStoredUser());
          setCaretakerCtxState(getCaretakerCtx());
        }
      } finally {
        setLoading(false);
      }
    }

    bootstrap();
  }, [doLogout, refreshUser]);

  // Caretaker 5-minute inactivity auto-logout (parity with CaretakerDashboardScreen.js)
  useEffect(() => {
    if (user?.role !== 'caretaker') return undefined;

    let timer: ReturnType<typeof setTimeout>;
    const resetTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        doLogout();
      }, CARETAKER_INACTIVITY_MS);
    };

    const events: Array<keyof WindowEventMap> = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((evt) => window.addEventListener(evt, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      clearTimeout(timer);
      events.forEach((evt) => window.removeEventListener(evt, resetTimer));
    };
  }, [user?.role, doLogout]);

  const login = useCallback((profile: UserProfile, uiRole?: UserRole) => {
    const role = uiRole || profile.role || 'patient';
    saveUiRole(role);
    const merged: UserProfile = { ...profile, role };
    setStoredUser(merged);
    setUserState(merged);
    if (role === 'caretaker') {
      setCaretakerCtxState(getCaretakerCtx());
    } else {
      setCaretakerCtxState(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        caretakerCtx,
        isLoggedIn: !!user,
        loading,
        login,
        refreshUser,
        logout: doLogout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
