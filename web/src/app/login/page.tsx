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
import { apiCaretakerLogin, apiGetDoctorProfile, apiGetMe, apiLogin } from '@/lib/api';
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
    activeClass: 'border-[#7889B9] bg-[#EAE7F8] text-[#293248] shadow-xs',
  },
  {
    id: 'doctor',
    label: 'Doctor',
    desc: 'Monitor patients, issue digital Rx & handle emergencies',
    icon: <Stethoscope className="h-4 w-4" />,
    activeClass: 'border-[#7889B9] bg-[#E5EDF8] text-[#293248] shadow-xs',
  },
  {
    id: 'caretaker',
    label: 'Caretaker',
    desc: 'Read-only monitoring via Patient ID & 6-digit PIN',
    icon: <HeartHandshake className="h-4 w-4" />,
    activeClass: 'border-[#C7B49A] bg-[#F7F2E9] text-[#5B472D] shadow-xs',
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
      let merged: UserProfile = { ...profile, role };
      if (role === 'doctor') {
        try {
          const docProfile = await apiGetDoctorProfile();
          merged = { ...merged, ...docProfile, role: 'doctor' };
        } catch {
          // still allow login if /me worked
        }
      }
      login(merged, role);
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
      <div className="grid w-full max-w-5xl grid-cols-1 items-center gap-8 lg:grid-cols-12">
        {/* Left Hero */}
        <div className="space-y-6 lg:col-span-6">
          <div className="inline-flex items-center gap-3 rounded-2xl border border-[#E6E9F0] bg-[#FCFDFF]/90 px-4 py-2.5 shadow-xs backdrop-blur-[8px]">
            <img src="/logo.png" alt="MediSync" className="h-10 w-10 rounded-xl object-cover" />
            <div>
              <p className="text-lg font-semibold tracking-tight text-[#293248]">MEDISYNC</p>
              <p className="text-xs font-medium text-[#727B8D]">Smart Medication Adherence</p>
            </div>
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-[#293248] sm:text-4xl">
            Calm, connected care for every dose and every visit.
          </h1>
          <p className="max-w-lg text-base leading-relaxed text-[#525B6E]">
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
              <p className="text-xs font-semibold text-[#2F5940]">Pillbox Sync</p>
              <p className="mt-1 text-xs text-[#525B6E]">6-state IST dose windows & offline queue</p>
            </GlassCard>
            <GlassCard variant="lavender" padding="sm">
              <p className="text-xs font-semibold text-[#4E457A]">AI Rx Scan</p>
              <p className="mt-1 text-xs text-[#525B6E]">Gemini OCR & drug safety checks</p>
            </GlassCard>
            <GlassCard variant="blue" padding="sm">
              <p className="text-xs font-semibold text-[#3A547A]">Digital Rx</p>
              <p className="mt-1 text-xs text-[#525B6E]">Signed letterhead & instant PDF print</p>
            </GlassCard>
          </div>
        </div>

        {/* Right Login Card */}
        <div className="lg:col-span-6">
          <GlassCard variant="strong" padding="lg" className="mx-auto w-full max-w-md">
            <h2 className="text-2xl font-bold text-[#293248]">Welcome Back</h2>
            <p className="mt-1 text-sm text-[#727B8D]">Choose your portal and sign in</p>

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
                      : 'border-[#E6E9F0] bg-[#FCFDFF] text-[#525B6E] hover:bg-[#F7F8FC]'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </div>

            <p className="mt-3 rounded-xl bg-[#F0F2F8] px-3.5 py-2 text-center text-xs font-medium text-[#525B6E]">
              {activeRoleObj.desc}
            </p>

            {error && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-[#E2C2C6] bg-[#F8EAEC] px-4 py-3 text-xs font-medium text-[#8A3B46]"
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
                          className="p-1 text-[#727B8D] hover:text-[#293248]"
                          aria-label={showPw ? 'Hide password' : 'Show password'}
                        >
                          {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      }
                    />
                    <div className="mt-1.5 flex justify-end">
                      <Link
                        href="/forgot-password"
                        className="text-xs font-semibold text-[#506091] hover:underline"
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

            <div className="mt-6 border-t border-[#E6E9F0] pt-4 text-center text-sm text-[#525B6E]">
              New to MediSync?{' '}
              <Link href="/register" className="font-semibold text-[#506091] hover:underline">
                Create Account →
              </Link>
            </div>
          </GlassCard>
        </div>
      </div>
    </div>
  );
}
