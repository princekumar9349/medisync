'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getHomePathForRole } from '@/components/layout/RequireRole';

export default function HomePage() {
  const { user, isLoggedIn, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!isLoggedIn) {
      router.replace('/login');
    } else {
      router.replace(getHomePathForRole(user));
    }
  }, [loading, isLoggedIn, user, router]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6">
      <div className="glass-surface-strong flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl p-2">
        <img src="/logo.png" alt="MediSync" className="h-full w-full rounded-xl object-cover" />
      </div>
      <div className="flex items-center gap-2 text-sm font-medium text-[#727B8D]">
        <Loader2 className="h-4 w-4 animate-spin text-[#7889B9]" />
        <span>Loading MediSync…</span>
      </div>
    </div>
  );
}
