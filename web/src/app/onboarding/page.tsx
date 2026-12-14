'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { HeartPulse } from 'lucide-react';
import { apiUpdateMe } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { RequireRole } from '@/components/layout/RequireRole';
import { GlassCard } from '@/components/ui/GlassCard';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

const GENDERS = ['Male', 'Female', 'Other'] as const;

export default function OnboardingPage() {
  const { user, login } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();

  const [age, setAge] = useState(user?.age ? String(user.age) : '');
  const [gender, setGender] = useState<string>(user?.gender ? user.gender : '');
  const [weight, setWeight] = useState(user?.weight ? String(user.weight) : '');
  const [bloodGroup, setBloodGroup] = useState(user?.blood_group || '');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAge = parseInt(age, 10);
    if (!parsedAge || parsedAge < 1 || parsedAge > 130 || !gender) {
      showToast('Please provide at least your Age and Gender.', 'warning');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        age: parsedAge,
        gender: gender.toLowerCase(),
        weight: weight ? parseFloat(weight) : null,
        blood_group: bloodGroup.trim() || null,
      };
      await apiUpdateMe(payload);
      if (user) {
        login({ ...user, ...payload }, 'patient');
      }
      showToast('Health profile completed!', 'success');
      router.replace('/patient');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <RequireRole allowedRoles={['patient']} allowOnboarding>
      <div className="flex min-h-screen items-center justify-center px-4 py-10">
        <div className="w-full max-w-lg">
          <GlassCard variant="strong" padding="lg">
            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#E7F1EA] text-[#2F513D]">
                <HeartPulse className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-[#293248]">Welcome to MediSync!</h1>
                <p className="text-sm text-[#727B8D]">
                  Complete your health profile to personalize dose timing and AI insights.
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <Input
                label="Age *"
                type="number"
                min={1}
                max={130}
                placeholder="e.g. 42"
                value={age}
                onChange={(e) => setAge(e.target.value)}
              />

              <div>
                <span className="mb-1.5 block text-xs font-semibold text-[#293248]">Gender *</span>
                <div className="grid grid-cols-3 gap-2.5">
                  {GENDERS.map((g) => {
                    const active = gender.toLowerCase() === g.toLowerCase();
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGender(g.toLowerCase())}
                        className={`min-h-[44px] rounded-xl border text-sm font-semibold transition ${
                          active
                            ? 'border-[#7889B9] bg-[#7889B9] text-white shadow-xs'
                            : 'border-[#E6E9F0] bg-[#FCFDFF] text-[#293248] hover:bg-[#F0F2F8]'
                        }`}
                      >
                        {g}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Weight (kg) (Optional)"
                  type="number"
                  step="0.1"
                  placeholder="e.g. 68.5"
                  value={weight}
                  onChange={(e) => setWeight(e.target.value)}
                />
                <Input
                  label="Blood Group (Optional)"
                  placeholder="e.g. O+"
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value.toUpperCase())}
                />
              </div>

              <Button type="submit" loading={saving} size="lg" className="w-full">
                Complete Profile
              </Button>
            </form>
          </GlassCard>
        </div>
      </div>
    </RequireRole>
  );
}
