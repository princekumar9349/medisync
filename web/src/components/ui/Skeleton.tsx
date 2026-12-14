import React from 'react';

export function ShimmerBlock({ className = '' }: { className?: string }) {
  return (
    <div
      className={`rounded-xl bg-[#F0F2F8] ${className}`}
    />
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="surface-card rounded-2xl p-5">
            <ShimmerBlock className="h-3.5 w-24" />
            <ShimmerBlock className="mt-3 h-7 w-16" />
            <ShimmerBlock className="mt-2.5 h-3 w-32" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="surface-card rounded-2xl p-6 lg:col-span-2">
          <ShimmerBlock className="h-4 w-44" />
          <ShimmerBlock className="mt-4 h-44 w-full" />
        </div>
        <div className="surface-card rounded-2xl p-6">
          <ShimmerBlock className="h-4 w-32" />
          <ShimmerBlock className="mt-4 h-44 w-full" />
        </div>
      </div>
    </div>
  );
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="surface-card flex items-center gap-4 rounded-2xl p-4">
          <ShimmerBlock className="h-11 w-11 shrink-0 rounded-xl" />
          <div className="flex-1 space-y-2">
            <ShimmerBlock className="h-4 w-1/3" />
            <ShimmerBlock className="h-3 w-2/3" />
          </div>
          <ShimmerBlock className="h-8 w-20 rounded-xl" />
        </div>
      ))}
    </div>
  );
}
