'use client';

import React from 'react';
import { Trash2 } from 'lucide-react';
import type { RxMedicineInput } from '@/types';
import { Input } from '@/components/ui/Input';

export function emptyRxMedicine(): RxMedicineInput {
  return {
    name: '',
    dosage: '',
    morning: true,
    afternoon: false,
    night: false,
    sos: false,
    duration_days: 5,
    instructions: '',
  };
}

export function validateRxMedicine(m: RxMedicineInput): string | null {
  if (!m.name.trim()) return 'Every medicine needs a name.';
  if (!m.morning && !m.afternoon && !m.night && !m.sos) {
    return `Choose when to take ${m.name.trim()}.`;
  }
  const days = Number(m.duration_days);
  if (!Number.isInteger(days) || days < 1 || days > 365) {
    return `Duration days for ${m.name.trim()} must be between 1 and 365.`;
  }
  return null;
}

export function MedicineFieldsRow({
  index,
  value,
  onChange,
  onRemove,
  canRemove = true,
}: {
  index: number;
  value: RxMedicineInput;
  onChange: (next: RxMedicineInput) => void;
  onRemove?: () => void;
  canRemove?: boolean;
}) {
  const slots: Array<{ key: 'morning' | 'afternoon' | 'night' | 'sos'; label: string }> = [
    { key: 'morning', label: 'Morning' },
    { key: 'afternoon', label: 'Afternoon' },
    { key: 'night', label: 'Night' },
    { key: 'sos', label: 'SOS (As needed)' },
  ];

  return (
    <div className="glass-surface-subtle space-y-4 rounded-2xl p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-[#506091]">
          Medicine {index + 1}
        </span>
        {canRemove && onRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Remove
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="sm:col-span-5">
          <Input
            label="Medicine Name *"
            placeholder="e.g. Paracetamol"
            value={value.name}
            onChange={(e) => onChange({ ...value, name: e.target.value })}
          />
        </div>
        <div className="sm:col-span-4">
          <Input
            label="Dose"
            placeholder="e.g. 500 mg"
            value={value.dosage}
            onChange={(e) => onChange({ ...value, dosage: e.target.value })}
          />
        </div>
        <div className="sm:col-span-3">
          <Input
            label="Days"
            type="number"
            min={1}
            max={365}
            value={String(value.duration_days)}
            onChange={(e) =>
              onChange({
                ...value,
                duration_days: Math.max(1, parseInt(e.target.value || '1', 10) || 1),
              })
            }
          />
        </div>
      </div>

      <div>
        <span className="mb-1.5 block text-xs font-semibold text-slate-700">Timing *</span>
        <div className="flex flex-wrap gap-2">
          {slots.map((slot) => {
            const active = value[slot.key];
            return (
              <button
                key={slot.key}
                type="button"
                onClick={() => onChange({ ...value, [slot.key]: !active })}
                className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'border-[#7889B9] bg-[#7889B9] text-white shadow-xs'
                    : 'border-[#E6E9F0] bg-[#FCFDFF] text-[#525B6E] hover:bg-[#F0F2F8]'
                }`}
              >
                {slot.label}
              </button>
            );
          })}
        </div>
      </div>

      <Input
        label="Instructions"
        placeholder="e.g. After food, with warm water"
        value={value.instructions}
        onChange={(e) => onChange({ ...value, instructions: e.target.value })}
      />
    </div>
  );
}
