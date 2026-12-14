'use client';

import React from 'react';
import { Award } from 'lucide-react';
import { GlassCard } from './GlassCard';

export function CelebrationBanner({ streak }: { streak: number }) {
  if (![3, 7, 14, 30].includes(streak)) return null;

  return (
    <GlassCard variant="mint">
      <div className="flex items-center gap-4">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/80 text-[#3E6950]">
          <Award className="h-5 w-5" />
        </div>
        <div className="flex-1">
          <h3 className="text-base font-semibold text-[#293248]">
            {streak}-Day Adherence Milestone
          </h3>
          <p className="mt-0.5 text-sm text-[#3E6950]">
            Steady consistency — you have completed all scheduled doses on time for {streak} consecutive days.
          </p>
        </div>
      </div>
    </GlassCard>
  );
}
