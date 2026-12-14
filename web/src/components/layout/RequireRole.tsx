'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { GlassCard } from '@/components/ui/GlassCard';
import { Button } from '@/components/ui/Button';
import type { UserRole } from '@/types';

export function getHomePathForRole(user: { role?: UserRole; age?: number | null; gender?: string | null } | null): string {
  if (!user) return '/login';
  if (user.role === 'caretaker') return '/caretaker';
  if (user.role === 'doctor') return '/doctor';
  if (!user.age || !user.gender) return '/onboarding';
  return '/patient';
}

function DoctorPending() {
  const { user, refreshUser, logout } = useAuth();
  const [checking, setChecking] = React.useState(false);

  const recheck = async () => {
    setChecking(true);
    try {
      await refreshUser();
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <GlassCard variant="strong" padding="lg" className="w-full max-w-md text-center">
        <h1 className="text-xl font-bold text-slate-800">Your doctor account is being verified</h1>
        <p className="mt-2 text-sm text-slate-600">
          We check every doctor before they can see patient records. The portal opens as soon as
          the MediSync admin approves {user?.email}.
        </p>
        <p className="mt-4 text-xs font-semibold uppercase text-slate-500">Your Doctor ID</p>
        <p className="mt-1 select-all text-2xl font-extrabold text-slate-900">{user?.patient_id || '—'}</p>
        <p className="mt-1 text-xs text-slate-500">Patients use this ID to connect with you.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Button onClick={recheck} loading={checking}>Check again</Button>
          <Button variant="secondary" onClick={logout}>Sign out</Button>
        </div>
      </GlassCard>
    </div>
  );
}

export function RequireRole({
  allowedRoles,
  allowOnboarding = false,
  children,
}: {
  allowedRoles?: UserRole[];
  allowOnboarding?: boolean;
  children: React.ReactNode;
}) {
  const { user, isLoggedIn, loading } = useAuth();
  const router = useRouter();

  const needsOnboarding =
    Boolean(user) &&
    user?.role === 'patient' &&
    (!user.age || !user.gender) &&
    !allowOnboarding;

  const wrongRole =
    Boolean(user) &&
    Boolean(allowedRoles) &&
    !allowedRoles!.includes(user!.role);

  useEffect(() => {
    if (loading) return;
    if (!isLoggedIn) {
      router.replace('/login');
      return;
    }
    if (needsOnboarding) {
      router.replace('/onboarding');
      return;
    }
    if (wrongRole) {
      router.replace(getHomePathForRole(user));
    }
  }, [loading, isLoggedIn, needsOnboarding, wrongRole, user, router]);

  if (loading || !isLoggedIn || needsOnboarding || wrongRole) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6">
        <div className="glass-surface-strong flex h-16 w-16 items-center justify-center rounded-2xl p-2">
          <img src="/logo.png" alt="MediSync" className="h-full w-full rounded-xl object-cover" />
        </div>
        <div className="flex items-center gap-2 text-sm font-medium text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-teal-500" />
          <span>Loading MediSync…</span>
        </div>
      </div>
    );
  }

  if (user?.role === 'doctor' && user.verification_pending) {
    return <DoctorPending />;
  }

  return <>{children}</>;
}
