'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Eye,
  EyeOff,
  HeartHandshake,
  Lock,
  Mail,
  ShieldCheck,
  Stethoscope,
  User,
} from 'lucide-react';
import { apiCaretakerLogin, apiGetDoctorProfile, apiGetMe, apiLogin, clearAuthStorage } from '@/lib/api';
import { ThemeSwitch } from '@/components/ui/ThemeSwitch';
import { useAuth } from '@/context/AuthContext';
import { getHomePathForRole } from '@/components/layout/RequireRole';
import type { UserProfile, UserRole } from '@/types';
import { GlassCard } from '@/components/ui/GlassCard';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';

const ROLES: Array<{
  id: UserRole;
  label: string;
  desc: string;
  icon: React.ReactNode;
  activeClass: string;
}> = [
  {
    id: 'patient',
    label: 'Patient',
    desc: 'Track doses, scan prescriptions & chat with doctors',
    icon: <User className="h-4 w-4" />,
    activeClass: 'border-teal-500 bg-violet-100 text-slate-800 shadow-xs',
  },
  {
    id: 'doctor',
    label: 'Doctor',
    desc: 'Monitor patients, issue digital Rx & handle emergencies',
    icon: <Stethoscope className="h-4 w-4" />,
    activeClass: 'border-teal-500 bg-teal-100 text-slate-800 shadow-xs',
  },
  {
    id: 'caretaker',
    label: 'Caretaker',
    desc: 'Read-only monitoring via Patient ID & 6-digit PIN',
    icon: <HeartHandshake className="h-4 w-4" />,
    activeClass: 'border-amber-400 bg-amber-100 text-amber-800 shadow-xs',
  },
];

export default function LoginPage() {
  const { user, isLoggedIn, login } = useAuth();
  const router = useRouter();

  const [role, setRole] = useState<UserRole>('patient');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);

  const [patientId, setPatientId] = useState('');
  const [caretakerPin, setCaretakerPin] = useState('');
  const [showPin, setShowPin] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isLoggedIn && user) {
      router.replace(getHomePathForRole(user));
    }
  }, [isLoggedIn, user, router]);

  const handleRoleSwitch = (nextRole: UserRole) => {
    setRole(nextRole);
    setError(null);
    setEmail('');
    setPassword('');
    setPatientId('');
    setCaretakerPin('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (role === 'caretaker') {
      const pid = patientId.trim().toUpperCase();
      const pin = caretakerPin.trim();
      if (!pid || !pin) {
        setError('Please enter both the Patient ID and Caretaker PIN.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await apiCaretakerLogin(pid, pin);
        const profile: UserProfile = {
          user_id: res.linked_patient_id,
          name: `Caretaker (${res.patient_name})`,
          email: '',
          role: 'caretaker',
          linked_patient_id: res.linked_patient_id,
          patient_name: res.patient_name,
          caretaker_name: res.caretaker_name,
          relationship: res.relationship,
        };
        login(profile, 'caretaker');
        router.replace('/caretaker');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to sign in as caretaker.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!email.trim() || !password) {
      setError('Please enter your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      await apiLogin(email.trim().toLowerCase(), password);
      const profile = await apiGetMe();
      const accountRole: UserRole = profile.role === 'doctor' ? 'doctor' : 'patient';
      if (accountRole !== role) {
        clearAuthStorage(); // wrong portal: don't stay signed in
        setError(
          accountRole === 'doctor'
            ? 'This is a doctor account. Select Doctor to sign in.'
            : 'This is a patient account. Select Patient to sign in.',
        );
        return;
      }
      let merged: UserProfile = { ...profile, role: accountRole };
      if (accountRole === 'doctor') {
        try {
          const docProfile = await apiGetDoctorProfile();
          merged = { ...merged, ...docProfile, role: 'doctor' };
        } catch {
          // still allow login if /me worked
        }
      }
      login(merged, accountRole);
      router.replace(getHomePathForRole(merged));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const activeRoleObj = ROLES.find((r) => r.id === role)!;

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10 sm:px-6">
      <ThemeSwitch className="fixed right-4 top-4 z-30" />
      <div className="grid w-full max-w-5xl grid-cols-1 items-center gap-8 lg:grid-cols-12">
        {/* Left Hero */}
        <div className="space-y-6 lg:col-span-6">
          <div className="inline-flex items-center gap-3 rounded-2xl border border-slate-200 bg-card/90 px-4 py-2.5 shadow-xs backdrop-blur-[8px]">
            <img src="/logo.png" alt="MediSync" className="h-10 w-10 rounded-xl object-cover" />
            <div>
              <p className="text-lg font-semibold tracking-tight text-slate-800">MEDISYNC</p>
              <p className="text-xs font-medium text-slate-500">Smart Medication Adherence</p>
            </div>
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-slate-800 sm:text-4xl">
            Calm, connected care for every dose and every visit.
          </h1>
          <p className="max-w-lg text-base leading-relaxed text-slate-600">
            Manage daily schedules, scan handwritten prescriptions with AI, consult your doctor in
            real time, and keep family caregivers effortlessly informed.
          </p>

          <div className="flex flex-wrap gap-2.5">
            <Badge tone="mint">
              <ShieldCheck className="h-3.5 w-3.5" />
              HIPAA-Minded Security
            </Badge>
            <Badge tone="lavender">
              <Lock className="h-3.5 w-3.5" />
              Encrypted Sessions
            </Badge>
            <Badge tone="blue">Real-Time Doctor Sync</Badge>
          </div>

          <div className="hidden grid-cols-3 gap-3 pt-2 sm:grid">
            <GlassCard variant="mint" padding="sm">
              <p className="text-xs font-semibold text-emerald-800">Pillbox Sync</p>
              <p className="mt-1 text-xs text-slate-600">6-state IST dose windows & offline queue</p>
            </GlassCard>
            <GlassCard variant="lavender" padding="sm">
              <p className="text-xs font-semibold text-violet-800">AI Rx Scan</p>
              <p className="mt-1 text-xs text-slate-600">Gemini OCR & drug safety checks</p>
            </GlassCard>
            <GlassCard variant="blue" padding="sm">
              <p className="text-xs font-semibold text-sky-800">Digital Rx</p>
              <p className="mt-1 text-xs text-slate-600">Signed letterhead & instant PDF print</p>
            </GlassCard>
          </div>
        </div>

        {/* Right Login Card */}
        <div className="lg:col-span-6">
          <GlassCard variant="strong" padding="lg" className="mx-auto w-full max-w-md">
            <h2 className="text-2xl font-bold text-slate-800">Welcome Back</h2>
            <p className="mt-1 text-sm text-slate-500">Choose your portal and sign in</p>

            {/* 3-Role Selector */}
            <div className="mt-5 grid grid-cols-3 gap-2">
              {ROLES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleRoleSwitch(item.id)}
                  className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border px-2 py-3 text-xs font-semibold transition ${
                    role === item.id
                      ? item.activeClass
                      : 'border-slate-200 bg-card text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </div>

            <p className="mt-3 rounded-xl bg-slate-100 px-3.5 py-2 text-center text-xs font-medium text-slate-600">
              {activeRoleObj.desc}
            </p>

            {error && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-rose-200 bg-rose-100 px-4 py-3 text-xs font-medium text-rose-700"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {role === 'caretaker' ? (
                <>
                  <Input
                    label="Patient ID"
                    placeholder="P-614961"
                    value={patientId}
                    onChange={(e) => setPatientId(e.target.value.toUpperCase())}
                    autoComplete="off"
                    className="font-mono uppercase"
                  />
                  <Input
                    label="4–6 Digit Caretaker PIN"
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="••••••"
                    value={caretakerPin}
                    onChange={(e) => setCaretakerPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    rightElement={
                      <button
                        type="button"
                        onClick={() => setShowPin((s) => !s)}
                        className="p-1 text-slate-400 hover:text-slate-700"
                        aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                      >
                        {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    }
                    hint="Ask the patient to generate a PIN in Profile → Caretaker Access."
                  />
                </>
              ) : (
                <>
                  <Input
                    label="Email Address"
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    leftIcon={<Mail className="h-4 w-4" />}
                  />
                  <div>
                    <Input
                      label="Password"
                      type={showPw ? 'text' : 'password'}
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                      leftIcon={<Lock className="h-4 w-4" />}
                      rightElement={
                        <button
                          type="button"
                          onClick={() => setShowPw((s) => !s)}
                          className="p-1 text-slate-500 hover:text-slate-800"
                          aria-label={showPw ? 'Hide password' : 'Show password'}
                        >
                          {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      }
                    />
                    <div className="mt-1.5 flex justify-end">
                      <Link
                        href="/forgot-password"
                        className="text-xs font-semibold text-teal-700 hover:underline"
                      >
                        Forgot password?
                      </Link>
                    </div>
                  </div>
                </>
              )}

              <Button
                type="submit"
                loading={submitting}
                variant={role === 'doctor' ? 'lavender' : 'primary'}
                className="w-full"
                size="lg"
                icon={<ArrowRight className="h-4 w-4" />}
              >
                {role === 'caretaker'
                  ? 'Access Caregiver Dashboard'
                  : `Sign In as ${activeRoleObj.label}`}
              </Button>
            </form>

            <div className="mt-6 border-t border-slate-200 pt-4 text-center text-sm text-slate-600">
              New to MediSync?{' '}
              <Link href="/register" className="font-semibold text-teal-700 hover:underline">
                Create Account →
              </Link>
            </div>
          </GlassCard>
        </div>
      </div>
    </div>
  );
}
