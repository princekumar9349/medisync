'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import type { UserRole } from '@/types';

export function getHomePathForRole(user: { role?: UserRole; age?: number | null; gender?: string | null } | null): string {
  if (!user) return '/login';
  if (user.role === 'caretaker') return '/caretaker';
  if (user.role === 'doctor') return '/doctor';
  if (!user.age || !user.gender) return '/onboarding';
  return '/patient';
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
        <div className="flex items-center gap-2 text-sm font-medium text-[#727B8D]">
          <Loader2 className="h-4 w-4 animate-spin text-[#7889B9]" />
          <span>Loading MediSync…</span>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
