import React from 'react';
import { Button } from './Button';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  compact?: boolean;
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      className={`glass-surface-subtle flex flex-col items-center justify-center rounded-2xl text-center ${
        compact ? 'px-5 py-8' : 'px-6 py-12'
      }`}
    >
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[#E5EDF8] text-[#6374A6]">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-[#293248]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-[#727B8D]">{description}</p>
      {actionLabel && onAction && (
        <div className="mt-5">
          <Button size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
