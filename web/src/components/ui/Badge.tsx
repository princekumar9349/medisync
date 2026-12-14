import React from 'react';

export type BadgeTone =
  | 'mint'
  | 'emerald'
  | 'lavender'
  | 'blue'
  | 'peach'
  | 'amber'
  | 'rose'
  | 'slate';

const TONE_MAP: Record<BadgeTone, string> = {
  mint: 'bg-[#E7F1EA] text-[#2F513D] border-[#CEE0D3]',
  emerald: 'bg-[#E7F1EA] text-[#2B4E39] border-[#C5DBC9]',
  lavender: 'bg-[#EAE7F8] text-[#453D70] border-[#D7D1EE]',
  blue: 'bg-[#E5EDF8] text-[#35466B] border-[#CFDCEF]',
  peach: 'bg-[#F7F2E9] text-[#664C2C] border-[#E5D9C4]',
  amber: 'bg-[#F7F2E9] text-[#664C2C] border-[#E5D9C4]',
  rose: 'bg-[#F8ECEE] text-[#7D323C] border-[#E8C9CE]',
  slate: 'bg-[#F0F2F8] text-[#4B556B] border-[#E6E9F0]',
};

export function Badge({
  tone = 'slate',
  className = '',
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${TONE_MAP[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
