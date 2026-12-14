'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Phone, ShieldCheck } from 'lucide-react';
import { apiSendOtp, apiVerifyOtp } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { getHomePathForRole } from '@/components/layout/RequireRole';
import { GlassCard } from '@/components/ui/GlassCard';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

function PhoneVerifyInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, refreshUser } = useAuth();

  const initialPhone = searchParams.get('phone') || user?.phone || '';
  const fromProfile = searchParams.get('fromProfile') === '1';

  const [step, setStep] = useState<1 | 2>(1);
  const [phone, setPhone] = useState(initialPhone);
  const [code, setCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const handleSendOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    setSuccess(null);
    if (phone.trim().length < 10) {
      setError('Please enter a valid phone number (at least 10 characters).');
      return;
    }
    setLoading(true);
    try {
      await apiSendOtp(phone.trim());
      setStep(2);
      setCooldown(60);
      setSuccess('OTP sent! Check your phone.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (code.length !== 6) {
      setError('Please enter the 6-digit OTP code.');
      return;
    }
    setLoading(true);
    try {
      await apiVerifyOtp(phone.trim(), code);
      await refreshUser();
      setSuccess('Phone verified successfully!');
      setTimeout(() => {
        if (fromProfile) {
          router.replace('/patient/profile');
        } else {
          router.replace(getHomePathForRole(user));
        }
      }, 1400);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid OTP code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <GlassCard variant="strong" padding="lg">
          <button
            type="button"
            onClick={() => (step === 2 ? setStep(1) : router.back())}
            className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#525B6E] hover:text-[#293248]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>

          <div className="mb-5 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[#E5EDF8] text-[#35466B]">
              {step === 1 ? <Phone className="h-6 w-6" /> : <ShieldCheck className="h-6 w-6" />}
            </div>
            <h1 className="text-xl font-bold text-[#293248]">Phone Verification</h1>
            <p className="mt-1 text-xs text-[#727B8D]">
              Verify your phone to enable AI reminder calls and caregiver alerts.
            </p>
          </div>

          <div className="mb-4 rounded-xl border border-[#E5D9C4] bg-[#F7F2E9] px-4 py-2.5 text-center text-xs font-medium text-[#664C2C]">
            Dev mode hint: when `MOCK_OTP_ENABLED=true`, OTP = <span className="font-mono font-semibold">123456</span>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-[#E2C2C6] bg-[#F8EAEC] px-4 py-3 text-xs font-medium text-[#8A3B46]">
              {error}
            </div>
          )}
          {success && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#CEE0D3] bg-[#E7F1EA] px-4 py-3 text-xs font-medium text-[#2F513D]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          {step === 1 ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <Input
                label="Phone Number"
                type="tel"
                placeholder="+91 9XXXXXXXXX"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
              <Button type="submit" loading={loading} className="w-full" size="lg">
                Send OTP
              </Button>
            </form>
          ) : (
            <form onSubmit={handleVerify} className="space-y-4">
              <Input
                label="6-Digit OTP"
                inputMode="numeric"
                maxLength={6}
                placeholder="123456"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="text-center font-mono text-lg tracking-[0.4em]"
              />
              <button
                type="button"
                disabled={cooldown > 0 || loading}
                onClick={() => handleSendOtp()}
                className="text-xs font-semibold text-[#506091] disabled:text-[#A0A8B8]"
              >
                {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
              </button>
              <Button type="submit" loading={loading} disabled={code.length < 6} className="w-full" size="lg">
                Verify Phone
              </Button>
            </form>
          )}

          <div className="mt-5 border-t border-[#E6E9F0] pt-4 text-center">
            <button
              type="button"
              onClick={() =>
                fromProfile ? router.replace('/patient/profile') : router.replace(getHomePathForRole(user))
              }
              className="text-xs font-semibold text-[#727B8D] hover:text-[#293248]"
            >
              Skip for now — Verify later from Profile
            </button>
          </div>
        </GlassCard>
      </div>
    </div>
  );
}

export default function PhoneVerifyPage() {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <PhoneVerifyInner />
    </Suspense>
  );
}
