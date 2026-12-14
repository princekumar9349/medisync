'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Shield } from 'lucide-react';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { GlassCard } from '@/components/ui/GlassCard';
import { Button } from '@/components/ui/Button';

const SECTIONS = [
  {
    title: 'Medication & Reminder Storage',
    body: 'Your medication schedules, dose events, and offline sync queues are stored securely to keep reminders accurate even during intermittent connectivity.',
  },
  {
    title: 'Prescription OCR & AI Processing',
    body: 'Uploaded prescription images are validated for size and clarity and processed via Google Gemini Vision to extract structured medication schedules for your review.',
  },
  {
    title: 'Caregiver Access',
    body: 'Caregiver sessions require your Patient ID and generated PIN. Caregivers operate strictly in read-only mode with automatic inactivity lockouts and instant revocation.',
  },
  {
    title: 'Notifications & Analytics',
    body: 'Adherence trends, reminder delivery analytics, and symptom reports are shared only with you and the doctors explicitly linked to your account.',
  },
  {
    title: 'Data Export & Deletion',
    body: 'You may export a copy of your health records or request full account deletion at any time from Profile → Data & Privacy.',
  },
];

export default function PrivacyPolicyPage() {
  return (
    <RequireRole allowedRoles={['patient']}>
      <AppShell
        title="Privacy Policy"
        subtitle="Last updated: May 2026"
        actions={
          <Link href="/patient/profile?tab=privacy">
            <Button variant="secondary" size="sm" icon={<ArrowLeft className="h-4 w-4" />}>
              Back to Profile
            </Button>
          </Link>
        }
      >
        <div className="mx-auto max-w-3xl space-y-4">
          <GlassCard variant="mint">
            <div className="flex items-start gap-3">
              <Shield className="mt-0.5 h-6 w-6 shrink-0 text-teal-700" />
              <p className="text-sm leading-relaxed text-slate-700">
                MediSync is committed to protecting your medical privacy. Access to patient schedules, prescriptions, and clinical messages is strictly controlled by authenticated role permissions.
              </p>
            </div>
          </GlassCard>

          {SECTIONS.map((s) => (
            <GlassCard key={s.title}>
              <h2 className="text-base font-bold text-slate-800">{s.title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{s.body}</p>
            </GlassCard>
          ))}
        </div>
      </AppShell>
    </RequireRole>
  );
}
