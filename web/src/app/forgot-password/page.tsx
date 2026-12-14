'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, Lock, Mail } from 'lucide-react';
import { apiForgotPassword, apiResetPassword } from '@/lib/api';
import { GlassCard } from '@/components/ui/GlassCard';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [showCPw, setShowCPw] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const pwChecks = [
    newPw.length >= 8,
    newPw.length >= 10,
    /[A-Z]/.test(newPw),
    /[0-9]/.test(newPw),
    /[^A-Za-z0-9]/.test(newPw),
  ];
  const score = pwChecks.filter(Boolean).length;
  const strengthLabel = ['Weak', 'Weak', 'Fair', 'Good', 'Strong', 'Excellent'][score];

  const handleSendCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }
    setLoading(true);
    try {
      await apiForgotPassword(email.trim().toLowerCase());
      setStep(2);
      setCooldown(60);
      setSuccessMsg('Reset code sent. Check your email or backend console in development mode.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset code.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPw.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (newPw !== confirmPw) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await apiResetPassword(email.trim().toLowerCase(), code, newPw);
      setSuccessMsg('Password reset successfully! Redirecting to Sign In…');
      setTimeout(() => router.replace('/login'), 1800);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Password reset failed.';
      setError(msg);
      if (/code|attempt/i.test(msg)) {
        setStep(2);
        setCode('');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <GlassCard variant="strong" padding="lg">
          <div className="mb-5 flex items-center justify-between">
            <button
              type="button"
              onClick={() => (step > 1 ? setStep((s) => (s - 1) as 1 | 2) : router.back())}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-800"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3].map((dot) => (
                <span
                  key={dot}
                  className={`h-2 rounded-full transition-all ${
                    step === dot ? 'w-6 bg-teal-500' : step > dot ? 'w-2 bg-emerald-600' : 'w-2 bg-slate-200'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="mb-5 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-violet-100 text-violet-800">
              {step === 1 ? (
                <Mail className="h-6 w-6" />
              ) : step === 2 ? (
                <KeyRound className="h-6 w-6" />
              ) : (
                <Lock className="h-6 w-6" />
              )}
            </div>
            <h1 className="text-xl font-bold text-slate-800">
              {step === 1
                ? 'Reset Password'
                : step === 2
                  ? 'Enter 6-Digit Code'
                  : 'Create New Password'}
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              {step === 1
                ? 'Enter your account email to receive a reset code.'
                : step === 2
                  ? `Enter the verification code sent to ${email}`
                  : 'Choose a strong password for your MediSync account.'}
            </p>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-100 px-4 py-3 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}
          {successMsg && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-100 px-4 py-3 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {step === 1 && (
            <form onSubmit={handleSendCode} className="space-y-4">
              <Input
                label="Email Address"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                hint="In development mode without SMTP, the reset code is logged in the backend server terminal."
              />
              <Button type="submit" loading={loading} className="w-full" size="lg">
                Send Reset Code
              </Button>
            </form>
          )}

          {step === 2 && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (code.length === 6) setStep(3);
              }}
              className="space-y-4"
            >
              <Input
                label="6-Digit Reset Code"
                inputMode="numeric"
                maxLength={6}
                placeholder="123456"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="text-center font-mono text-lg tracking-[0.4em]"
              />
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  disabled={cooldown > 0 || loading}
                  onClick={() => handleSendCode()}
                  className="font-semibold text-teal-700 disabled:text-slate-400"
                >
                  {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend Code'}
                </button>
              </div>
              <Button type="submit" disabled={code.length < 6} className="w-full" size="lg">
                Continue
              </Button>
            </form>
          )}

          {step === 3 && (
            <form onSubmit={handleReset} className="space-y-4">
              <div>
                <Input
                  label="New Password (min 8 chars)"
                  type={showPw ? 'text' : 'password'}
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  rightElement={
                    <button
                      type="button"
                      onClick={() => setShowPw((s) => !s)}
                      className="p-1 text-slate-500 hover:text-slate-800"
                    >
                      {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  }
                />
                <div className="mt-2 flex items-center justify-between text-xs">
                  <div className="flex flex-1 gap-1 pr-3">
                    {[1, 2, 3, 4, 5].map((i) => (
                      <span
                        key={i}
                        className={`h-1.5 flex-1 rounded-full ${
                          score >= i ? 'bg-teal-500' : 'bg-slate-200'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="font-medium text-slate-600">{strengthLabel}</span>
                </div>
              </div>

              <Input
                label="Confirm New Password"
                type={showCPw ? 'text' : 'password'}
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
                rightElement={
                  <button
                    type="button"
                    onClick={() => setShowCPw((s) => !s)}
                    className="p-1 text-slate-500 hover:text-slate-800"
                  >
                    {showCPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                }
              />

              <Button type="submit" loading={loading} className="w-full" size="lg">
                Reset Password
              </Button>
            </form>
          )}

          <div className="mt-5 border-t border-slate-200 pt-4 text-center">
            <Link href="/login" className="text-xs font-semibold text-teal-700 hover:underline">
              ← Back to Sign In
            </Link>
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
