'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  Stethoscope,
  User,
} from 'lucide-react';
import { apiGetDoctorProfile, apiGetMe, apiLogin, apiRegister } from '@/lib/api';
import { ThemeSwitch } from '@/components/ui/ThemeSwitch';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { UserProfile, UserRole } from '@/types';
import { GlassCard } from '@/components/ui/GlassCard';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';

export default function RegisterPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();

  const [role, setRole] = useState<'patient' | 'doctor'>('patient');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [specialization, setSpecialization] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [createdInfo, setCreatedInfo] = useState<{
    patientId: string;
    phone: string;
    profile: UserProfile;
    role: 'patient' | 'doctor';
  } | null>(null);

  const checks = [
    { label: '8+ characters', pass: password.length >= 8 },
    { label: 'Uppercase letter (A-Z)', pass: /[A-Z]/.test(password) },
    { label: 'Number (0-9)', pass: /[0-9]/.test(password) },
    { label: 'Special char (@#!$...)', pass: /[^A-Za-z0-9]/.test(password) },
  ];
  const strengthCount = checks.filter((c) => c.pass).length;

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim() || !email.trim() || !password) {
      setError('Full name, email address, and password are required.');
      return;
    }
    if (checks.some((c) => !c.pass)) {
      setError('Please meet all password strength requirements.');
      return;
    }

    setLoading(true);
    try {
      const reg = await apiRegister({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
        role,
        phone: phone.trim() || null,
        specialization: role === 'doctor' ? specialization.trim() || null : null,
        verify_phone_now: false,
      });

      await apiLogin(email.trim().toLowerCase(), password);
      const profile = await apiGetMe();
      const accountRole: UserRole = profile.role === 'doctor' ? 'doctor' : 'patient';
      let merged: UserProfile = { ...profile, role: accountRole };
      if (accountRole === 'doctor') {
        try {
          const docProfile = await apiGetDoctorProfile();
          merged = { ...merged, ...docProfile, role: 'doctor' };
        } catch {
          // optional
        }
      }

      setCreatedInfo({
        patientId: reg.user?.patient_id || profile.patient_id || '',
        phone: phone.trim(),
        profile: merged,
        role: accountRole,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const finishOnboardingRoute = (dest: 'dashboard' | 'phone') => {
    if (!createdInfo) return;
    login(createdInfo.profile, createdInfo.role);
    if (dest === 'phone') {
      router.replace(`/phone-verify?phone=${encodeURIComponent(createdInfo.phone)}&fromProfile=0`);
      return;
    }
    if (createdInfo.role === 'doctor') {
      router.replace('/doctor');
    } else if (!createdInfo.profile.age || !createdInfo.profile.gender) {
      router.replace('/onboarding');
    } else {
      router.replace('/patient');
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <ThemeSwitch className="fixed right-4 top-4 z-30" />
      <div className="w-full max-w-lg">
        <div className="mb-6 flex items-center justify-center gap-3">
          <img src="/logo.png" alt="MediSync" className="h-11 w-11 rounded-xl object-cover shadow-xs" />
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-800">MEDISYNC</h1>
            <p className="text-xs text-slate-500">Create your healthcare account</p>
          </div>
        </div>

        <GlassCard variant="strong" padding="lg">
          {createdInfo ? (
            <div className="space-y-5 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-800">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-slate-800">Account Created!</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Save your unique MediSync ID to connect with your care network.
                </p>
              </div>

              {createdInfo.patientId && (
                <div className="glass-surface-subtle flex items-center justify-between rounded-2xl px-4 py-3">
                  <div className="text-left">
                    <p className="text-xs font-medium text-slate-500">
                      Your {createdInfo.role === 'doctor' ? 'Doctor' : 'Patient'} ID
                    </p>
                    <p className="font-mono text-lg font-bold text-teal-700">
                      {createdInfo.patientId}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(createdInfo.patientId);
                      showToast('ID copied to clipboard', 'success');
                    }}
                    icon={<Copy className="h-3.5 w-3.5" />}
                  >
                    Copy
                  </Button>
                </div>
              )}

              <div className="space-y-2.5 pt-2">
                <Button className="w-full" onClick={() => finishOnboardingRoute('phone')}>
                  Verify Phone (Optional)
                </Button>
                <Button
                  variant="secondary"
                  className="w-full"
                  onClick={() => finishOnboardingRoute('dashboard')}
                >
                  Skip — Verify later from Profile
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1.5">
                <button
                  type="button"
                  onClick={() => setRole('patient')}
                  className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition ${
                    role === 'patient'
                      ? 'bg-teal-500 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-800'
                  }`}
                >
                  <User className="h-4 w-4" />
                  Patient
                </button>
                <button
                  type="button"
                  onClick={() => setRole('doctor')}
                  className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition ${
                    role === 'doctor'
                      ? 'bg-teal-500 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-800'
                  }`}
                >
                  <Stethoscope className="h-4 w-4" />
                  Doctor
                </button>
              </div>

              <p className="mt-3 text-center text-xs font-medium text-slate-500">
                {role === 'doctor'
                  ? 'Prescribe digitally, monitor adherence, and respond to patient alerts.'
                  : 'Track your doses, scan prescriptions, and connect with your doctor.'}
              </p>

              {error && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-rose-200 bg-rose-100 px-4 py-3 text-xs font-medium text-rose-700"
                >
                  {error}
                </div>
              )}

              <form onSubmit={handleRegister} className="mt-5 space-y-4">
                <Input
                  label="Full Name *"
                  placeholder={role === 'doctor' ? 'Dr. Priya Sharma' : 'Aarav Patel'}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  leftIcon={<User className="h-4 w-4" />}
                />
                <Input
                  label="Email Address *"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  leftIcon={<Mail className="h-4 w-4" />}
                />
                <div>
                  <Input
                    label="Password *"
                    type={showPw ? 'text' : 'password'}
                    placeholder="Create a strong password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    leftIcon={<Lock className="h-4 w-4" />}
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
                  {/* Strength bar + checklist */}
                  <div className="mt-2.5 grid grid-cols-4 gap-1.5">
                    {[1, 2, 3, 4].map((seg) => (
                      <div
                        key={seg}
                        className={`h-1.5 rounded-full transition ${
                          strengthCount >= seg
                            ? strengthCount <= 2
                              ? 'bg-amber-400'
                              : strengthCount === 3
                                ? 'bg-teal-500'
                                : 'bg-emerald-600'
                            : 'bg-slate-200'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-1.5">
                    {checks.map((c) => (
                      <div
                        key={c.label}
                        className={`flex items-center gap-1.5 text-xs font-medium ${
                          c.pass ? 'text-emerald-800' : 'text-slate-500'
                        }`}
                      >
                        <Check className={`h-3 w-3 ${c.pass ? 'opacity-100' : 'opacity-30'}`} />
                        <span>{c.label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {role === 'doctor' && (
                  <Input
                    label="Specialization (Optional)"
                    placeholder="e.g. Internal Medicine, Cardiology"
                    value={specialization}
                    onChange={(e) => setSpecialization(e.target.value)}
                    rightElement={<Badge tone="slate">Optional</Badge>}
                  />
                )}

                <Input
                  label="Phone Number (Optional)"
                  type="tel"
                  placeholder="+91 9XXXXXXXXX"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  leftIcon={<Phone className="h-4 w-4" />}
                  rightElement={<Badge tone="slate">Optional</Badge>}
                />

                <Button
                  type="submit"
                  loading={loading}
                  variant={role === 'doctor' ? 'lavender' : 'primary'}
                  className="w-full"
                  size="lg"
                >
                  Create Account
                </Button>
              </form>

              <div className="mt-5 border-t border-slate-200 pt-4 text-center text-sm text-slate-600">
                Already have an account?{' '}
                <Link href="/login" className="font-semibold text-teal-700 hover:underline">
                  Sign In
                </Link>
              </div>
            </>
          )}
        </GlassCard>
      </div>
    </div>
  );
}
