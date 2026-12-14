'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  FlaskConical,
  HeartHandshake,
  KeyRound,
  Lock,
  PhoneCall,
  RefreshCw,
  Shield,
  ShieldAlert,
  Trash2,
  User,
} from 'lucide-react';
import {
  apiGenerateCaretakerPin,
  apiGetAnalyticsSummary,
  apiGetCaretakerStatus,
  apiGetMe,
  apiGetPillboxSlots,
  apiGetPrescriptions,
  apiRevokeCaretakerAccess,
  apiSendOtp,
  apiSetCaretakerPin,
  apiToggleCaretakerAccess,
  apiUpdateCaregiver,
  apiUpdateCallingPreferences,
  apiUpdateMe,
  apiVerifyCaretakerPin,
  apiVerifyOtp,
  setCaretakerCtx,
} from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { speakAsNurse } from '@/lib/nurseVoice';
import type { CaretakerStatus } from '@/types';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { GlassCard } from '@/components/ui/GlassCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';

type ProfileTab = 'general' | 'calling' | 'caretaker' | 'privacy';

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];
const GENDERS = ['Male', 'Female', 'Other'];
const RELATIONSHIPS = ['Spouse', 'Child', 'Parent', 'Sibling', 'Caregiver', 'Other'];

function PatientProfileInner() {
  const { user, login, refreshUser, logout } = useAuth();
  const {
    isElderlyMode,
    isHighContrast,
    voiceOutput,
    language,
    setElderlyMode,
    setHighContrast,
    setVoiceOutput,
    setLanguage,
  } = useTheme();
  const { showToast, confirm } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();

  const paramTab = searchParams.get('tab');
  const [tabOverride, setTabOverride] = useState<ProfileTab | null>(null);
  const tab: ProfileTab =
    tabOverride ??
    (paramTab === 'calling' || paramTab === 'caretaker' || paramTab === 'privacy'
      ? paramTab
      : 'general');
  const setTab = (next: ProfileTab) => {
    setTabOverride(next);
    router.replace(`/patient/profile?tab=${next}`);
  };

  // Edit Profile Modal
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    age: user?.age ? String(user.age) : '',
    weight: user?.weight ? String(user.weight) : '',
    gender: user?.gender || '',
    blood_group: user?.blood_group || '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Caregiver Switch Modal
  const [cgSwitchOpen, setCgSwitchOpen] = useState(false);
  const [cgPin, setCgPin] = useState('');
  const [verifyingSwitch, setVerifyingSwitch] = useState(false);

  // Calling & Caregiver tab state
  const [callPhone, setCallPhone] = useState(user?.phone || '');
  const [phoneVerified, setPhoneVerified] = useState(Boolean(user?.phone_verified));
  const [otpModalOpen, setOtpModalOpen] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);

  const [autoCalling, setAutoCalling] = useState(
    Boolean(user?.calling_preferences?.enable_auto_calling),
  );
  const [callLang, setCallLang] = useState<'en' | 'hi'>(
    user?.calling_preferences?.language === 'hi' ? 'hi' : 'en',
  );
  const [voiceType, setVoiceType] = useState<'female' | 'male'>(
    user?.calling_preferences?.voice_type === 'male' ? 'male' : 'female',
  );
  const [criticalOnly, setCriticalOnly] = useState(
    Boolean(user?.calling_preferences?.critical_only),
  );
  const [caregiverEsc, setCaregiverEsc] = useState(
    user?.calling_preferences?.caregiver_escalation !== false,
  );
  const [cgName, setCgName] = useState(user?.caregiver_name || '');
  const [cgPhone, setCgPhone] = useState(user?.caregiver_phone || '');
  const [cgRel, setCgRel] = useState(user?.caregiver_relation || '');
  const [savingCalling, setSavingCalling] = useState(false);

  // Caretaker Access tab state
  const [ctStatus, setCtStatus] = useState<CaretakerStatus | null>(null);
  const [ctNameInput, setCtNameInput] = useState('');
  const [ctRelInput, setCtRelInput] = useState('Child');
  const [newPin, setNewPin] = useState<string | null>(null);
  const [pinVisible, setPinVisible] = useState(true);
  const [manualPin, setManualPin] = useState('');
  const [ctBusy, setCtBusy] = useState(false);

  // Privacy export
  const [exporting, setExporting] = useState(false);

  const loadCaretakerStatus = useCallback(async () => {
    try {
      const s = await apiGetCaretakerStatus();
      setCtStatus(s);
      if (s.caretaker_name) setCtNameInput(s.caretaker_name);
      if (s.relationship) setCtRelInput(s.relationship);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (tab === 'caretaker') {
      void Promise.resolve().then(() => loadCaretakerStatus());
    }
  }, [tab, loadCaretakerStatus]);

  // Auto-hide newly generated PIN after 8s
  useEffect(() => {
    if (!newPin || !pinVisible) return undefined;
    const t = setTimeout(() => setPinVisible(false), 8000);
    return () => clearTimeout(t);
  }, [newPin, pinVisible]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editForm.name.trim()) {
      showToast('Full name is required.', 'warning');
      return;
    }
    setSavingProfile(true);
    try {
      await apiUpdateMe({
        name: editForm.name.trim(),
        phone: editForm.phone.trim() || null,
        age: editForm.age ? parseInt(editForm.age, 10) : null,
        weight: editForm.weight ? parseFloat(editForm.weight) : null,
        gender: editForm.gender ? editForm.gender.toLowerCase() : null,
        blood_group: editForm.blood_group || null,
      });
      await refreshUser();
      setEditOpen(false);
      showToast('Profile updated!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSwitchCaregiver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.patient_id || cgPin.length < 4) {
      showToast('Enter your 4–6 digit Caretaker PIN.', 'warning');
      return;
    }
    setVerifyingSwitch(true);
    try {
      const res = await apiVerifyCaretakerPin(user.patient_id, cgPin);
      if (res.verified) {
        setCaretakerCtx({
          linked_patient_id: user.patient_id,
          patient_name: res.patient_name || user.name,
          expires_in: 1800,
          logged_at: Date.now(),
        });
        login(
          {
            ...user,
            name: `Caretaker (${res.patient_name || user.name})`,
            role: 'caretaker',
            linked_patient_id: user.patient_id,
            patient_name: res.patient_name || user.name,
          },
          'caretaker',
        );
        setCgSwitchOpen(false);
        router.replace('/caretaker');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid Caretaker PIN.', 'error');
    } finally {
      setVerifyingSwitch(false);
    }
  };

  const handleSendCallingOtp = async () => {
    if (callPhone.trim().length < 10) {
      showToast('Enter a valid phone number (at least 10 digits).', 'warning');
      return;
    }
    setOtpBusy(true);
    try {
      await apiSendOtp(callPhone.trim());
      setOtpCode('');
      setOtpModalOpen(true);
      showToast('OTP sent to your phone.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to send OTP.', 'error');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyCallingOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otpCode.length !== 6) {
      showToast('Enter the 6-digit OTP code.', 'warning');
      return;
    }
    setOtpBusy(true);
    try {
      await apiVerifyOtp(callPhone.trim(), otpCode);
      await refreshUser();
      setPhoneVerified(true);
      setOtpModalOpen(false);
      showToast('Phone number verified!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid OTP.', 'error');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleSaveCalling = async () => {
    setSavingCalling(true);
    try {
      await apiUpdateCallingPreferences({
        enable_auto_calling: autoCalling,
        language: callLang,
        voice_type: voiceType,
        critical_only: criticalOnly,
        caregiver_escalation: caregiverEsc,
      });
      if (cgName.trim() || cgPhone.trim()) {
        await apiUpdateCaregiver({
          caregiver_name: cgName.trim() || undefined,
          caregiver_phone: cgPhone.trim() || undefined,
          caregiver_relation: cgRel.trim() || undefined,
        });
      }
      await refreshUser();
      showToast('Calling & caregiver settings saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save calling settings.', 'error');
    } finally {
      setSavingCalling(false);
    }
  };

  const handleGeneratePin = async () => {
    if (ctStatus?.has_caretaker_pin) {
      const ok = await confirm({
        title: 'Regenerate Caretaker PIN?',
        message: 'Generating a new PIN immediately invalidates any active caretaker sessions.',
        confirmLabel: 'Regenerate PIN',
        tone: 'warning',
      });
      if (!ok) return;
    }
    setCtBusy(true);
    try {
      const res = await apiGenerateCaretakerPin(ctNameInput.trim() || null, ctRelInput || null);
      setNewPin(res.plain_pin);
      setPinVisible(true);
      await loadCaretakerStatus();
      showToast('New Caretaker PIN generated. Save it now — shown only once.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to generate PIN.', 'error');
    } finally {
      setCtBusy(false);
    }
  };

  const handleSetManualPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(manualPin)) {
      showToast('PIN must be 4 to 6 digits.', 'warning');
      return;
    }
    setCtBusy(true);
    try {
      await apiSetCaretakerPin(manualPin, ctNameInput.trim() || undefined);
      setNewPin(manualPin);
      setPinVisible(true);
      setManualPin('');
      await loadCaretakerStatus();
      showToast('Caretaker PIN updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to set PIN.', 'error');
    } finally {
      setCtBusy(false);
    }
  };

  const handleToggleCt = async (enabled: boolean) => {
    if (enabled && !ctStatus?.has_caretaker_pin) {
      showToast('Generate a Caretaker PIN before enabling access.', 'warning');
      return;
    }
    try {
      await apiToggleCaretakerAccess(enabled);
      await loadCaretakerStatus();
      showToast(`Caretaker login ${enabled ? 'enabled' : 'disabled'}.`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to toggle access.', 'error');
    }
  };

  const handleRevokeCt = async () => {
    const ok = await confirm({
      title: 'Revoke all caretaker access?',
      message: 'This clears the PIN and ends all active caretaker sessions immediately.',
      confirmLabel: 'Revoke Access',
      tone: 'danger',
    });
    if (!ok) return;
    setCtBusy(true);
    try {
      await apiRevokeCaretakerAccess();
      setNewPin(null);
      await loadCaretakerStatus();
      showToast('All caretaker access revoked.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to revoke access.', 'error');
    } finally {
      setCtBusy(false);
    }
  };

  const handleExportData = async () => {
    setExporting(true);
    try {
      const [meRes, rxRes, pbRes, anRes] = await Promise.allSettled([
        apiGetMe(),
        apiGetPrescriptions(100, 0),
        apiGetPillboxSlots(),
        apiGetAnalyticsSummary(),
      ]);
      const bundle = {
        exported_at: new Date().toISOString(),
        profile: meRes.status === 'fulfilled' ? meRes.value : user,
        prescriptions: rxRes.status === 'fulfilled' ? rxRes.value.prescriptions : [],
        pillbox_today: pbRes.status === 'fulfilled' ? pbRes.value : null,
        analytics: anRes.status === 'fulfilled' ? anRes.value : null,
      };
      const blob = new Blob([JSON.stringify(bundle, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `medisync-export-${user?.patient_id || 'data'}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('Your health data JSON export has been downloaded.', 'success');
    } catch {
      showToast('Failed to export data.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteAccount = async () => {
    const ok = await confirm({
      title: 'Request Account Deletion?',
      message:
        'Permanent deletion erases all prescriptions, adherence logs, and chat history. For HIPAA-safe verification, please contact support@medisync.app or message Support.',
      confirmLabel: 'Understood',
      tone: 'danger',
    });
    if (ok) {
      showToast('Please contact support@medisync.app from your registered email to finalize deletion.', 'info');
    }
  };

  return (
    <RequireRole allowedRoles={['patient']}>
      <AppShell
        title="Profile & Settings"
        subtitle="Manage your health profile, AI calling, caregiver PIN, and privacy"
      >
        <div className="space-y-6">
          {/* Sub-tabs */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'general', label: 'Account & Accessibility', icon: <User className="h-4 w-4" /> },
                { id: 'calling', label: 'Calling & Caregiver', icon: <PhoneCall className="h-4 w-4" /> },
                { id: 'caretaker', label: 'Caretaker PIN Access', icon: <KeyRound className="h-4 w-4" /> },
                { id: 'privacy', label: 'Data & Privacy', icon: <Shield className="h-4 w-4" /> },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold transition ${
                  tab === t.id
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'glass-surface-subtle text-slate-600 hover:bg-card'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          {tab === 'general' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Profile Card */}
              <GlassCard variant="mint" className="space-y-5 lg:col-span-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-600 text-xl font-bold text-white shadow-xs">
                      {(user?.name || 'P').slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <h2 className="text-xl font-bold text-slate-800">{user?.name}</h2>
                      <p className="text-sm text-slate-500">{user?.email}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {user?.patient_id && (
                          <Badge tone="mint">
                            <span className="font-mono">ID: {user.patient_id}</span>
                          </Badge>
                        )}
                        {user?.blood_group && <Badge tone="rose">{user.blood_group}</Badge>}
                        {user?.age && <Badge tone="slate">{user.age} yrs</Badge>}
                      </div>
                    </div>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setEditOpen(true)}
                    icon={<Edit3 className="h-3.5 w-3.5" />}
                  >
                    Edit
                  </Button>
                </div>

                {!user?.phone_verified && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3">
                    <div>
                      <p className="text-xs font-bold text-amber-900">Phone number not verified</p>
                      <p className="text-xs text-amber-800">
                        Verify your number to receive AI dose reminder calls.
                      </p>
                    </div>
                    <Link href={`/phone-verify?phone=${encodeURIComponent(user?.phone || '')}&fromProfile=1`}>
                      <Button size="sm">Verify Phone</Button>
                    </Link>
                  </div>
                )}

                <div className="glass-surface-subtle flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
                  <div className="flex items-center gap-3">
                    <HeartHandshake className="h-5 w-5 text-amber-600" />
                    <div>
                      <p className="text-sm font-bold text-slate-800">Switch to Caregiver View</p>
                      <p className="text-xs text-slate-500">Requires your 4–6 digit Caretaker PIN</p>
                    </div>
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => setCgSwitchOpen(true)}>
                    Switch View
                  </Button>
                </div>
              </GlassCard>

              {/* Accessibility & Presentation Tools */}
              <GlassCard className="space-y-4 lg:col-span-6">
                <h3 className="text-base font-bold text-slate-800">Accessibility &amp; Voice</h3>

                <label className="glass-surface-subtle flex cursor-pointer items-center justify-between rounded-2xl px-4 py-3 text-sm">
                  <div>
                    <p className="font-semibold text-slate-800">Elderly Mode</p>
                    <p className="text-xs text-slate-500">Larger text &amp; easier tap targets</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={isElderlyMode}
                    onChange={(e) => setElderlyMode(e.target.checked)}
                    className="h-4 w-4 accent-teal-600"
                  />
                </label>

                <label className="glass-surface-subtle flex cursor-pointer items-center justify-between rounded-2xl px-4 py-3 text-sm">
                  <div>
                    <p className="font-semibold text-slate-800">High Contrast Mode</p>
                    <p className="text-xs text-slate-500">Maximum legibility dark surface theme</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={isHighContrast}
                    onChange={(e) => setHighContrast(e.target.checked)}
                    className="h-4 w-4 accent-teal-600"
                  />
                </label>

                <label className="glass-surface-subtle flex cursor-pointer items-center justify-between rounded-2xl px-4 py-3 text-sm">
                  <div>
                    <p className="font-semibold text-slate-800">Spoken Dose Feedback</p>
                    <p className="text-xs text-slate-500">Confirm taken/skipped doses aloud</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={voiceOutput}
                    onChange={(e) => {
                      setVoiceOutput(e.target.checked);
                      if (e.target.checked) speakAsNurse('Voice feedback enabled.');
                    }}
                    className="h-4 w-4 accent-teal-600"
                  />
                </label>

                <div className="glass-surface-subtle flex items-center justify-between rounded-2xl px-4 py-3 text-sm">
                  <span className="font-semibold text-slate-800">Preferred Language</span>
                  <div className="flex rounded-xl bg-slate-200/70 p-1">
                    {(['EN', 'HI'] as const).map((l) => (
                      <button
                        key={l}
                        type="button"
                        onClick={() => setLanguage(l)}
                        className={`rounded-lg px-3 py-1 text-xs font-bold ${
                          language === l ? 'bg-teal-600 text-white' : 'text-slate-600'
                        }`}
                      >
                        {l === 'EN' ? 'English' : 'हिंदी'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <Link href="/patient/demo">
                    <Button
                      variant="secondary"
                      size="sm"
                      className="w-full"
                      icon={<FlaskConical className="h-4 w-4" />}
                    >
                      Demo Simulator
                    </Button>
                  </Link>
                  <Link href="/patient/privacy-policy">
                    <Button
                      variant="secondary"
                      size="sm"
                      className="w-full"
                      icon={<FileText className="h-4 w-4" />}
                    >
                      Privacy Policy
                    </Button>
                  </Link>
                </div>
              </GlassCard>
            </div>
          )}

          {tab === 'calling' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <GlassCard className="space-y-4 lg:col-span-6">
                <h2 className="text-base font-bold text-slate-800">Verified Phone &amp; AI Calling</h2>
                <div className="flex items-end gap-2">
                  <Input
                    label="Your Phone Number"
                    type="tel"
                    disabled={phoneVerified}
                    value={callPhone}
                    onChange={(e) => setCallPhone(e.target.value)}
                  />
                  {phoneVerified ? (
                    <Button variant="secondary" onClick={() => setPhoneVerified(false)}>
                      Change
                    </Button>
                  ) : (
                    <Button onClick={handleSendCallingOtp} loading={otpBusy}>
                      Verify
                    </Button>
                  )}
                </div>
                {phoneVerified && (
                  <Badge tone="emerald">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Phone Verified
                  </Badge>
                )}

                <label className="glass-surface-subtle flex cursor-pointer items-center justify-between rounded-2xl px-4 py-3 text-sm">
                  <div>
                    <p className="font-semibold text-slate-800">Enable AI Auto-Calling</p>
                    <p className="text-xs text-slate-500">Automated reminder calls on missed doses</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={autoCalling}
                    onChange={(e) => {
                      if (e.target.checked && !phoneVerified) {
                        showToast('Please verify your phone number first.', 'warning');
                        return;
                      }
                      setAutoCalling(e.target.checked);
                    }}
                    className="h-4 w-4 accent-teal-600"
                  />
                </label>

                {autoCalling && (
                  <div className="space-y-3 rounded-2xl border border-teal-200/70 bg-teal-50/40 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-700">Call Language</span>
                      <div className="flex gap-1.5">
                        {(['en', 'hi'] as const).map((l) => (
                          <button
                            key={l}
                            type="button"
                            onClick={() => setCallLang(l)}
                            className={`rounded-xl px-3 py-1 text-xs font-bold ${
                              callLang === l ? 'bg-teal-600 text-white' : 'bg-card text-slate-600'
                            }`}
                          >
                            {l === 'en' ? 'English' : 'Hindi'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-700">Voice Type</span>
                      <div className="flex gap-1.5">
                        {(['female', 'male'] as const).map((v) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => setVoiceType(v)}
                            className={`rounded-xl px-3 py-1 text-xs font-bold capitalize ${
                              voiceType === v ? 'bg-teal-600 text-white' : 'bg-card text-slate-600'
                            }`}
                          >
                            {v}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="flex cursor-pointer items-center justify-between text-xs font-semibold text-slate-700">
                      <span>Critical Medicines Only</span>
                      <input
                        type="checkbox"
                        checked={criticalOnly}
                        onChange={(e) => setCriticalOnly(e.target.checked)}
                        className="h-4 w-4 accent-teal-600"
                      />
                    </label>
                  </div>
                )}
              </GlassCard>

              <GlassCard className="space-y-4 lg:col-span-6">
                <h2 className="text-base font-bold text-slate-800">Caregiver Escalation Contact</h2>

                <label className="glass-surface-subtle flex cursor-pointer items-center justify-between rounded-2xl px-4 py-3 text-sm">
                  <div>
                    <p className="font-semibold text-slate-800">Enable Caregiver Escalation</p>
                    <p className="text-xs text-slate-500">Alert family if critical doses are missed</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={caregiverEsc}
                    onChange={(e) => setCaregiverEsc(e.target.checked)}
                    className="h-4 w-4 accent-teal-600"
                  />
                </label>

                {caregiverEsc && (
                  <div className="space-y-3">
                    <Input
                      label="Caregiver Name"
                      placeholder="e.g. Rohan Sharma"
                      value={cgName}
                      onChange={(e) => setCgName(e.target.value)}
                    />
                    <Input
                      label="Caregiver Phone"
                      type="tel"
                      placeholder="+91 9XXXXXXXXX"
                      value={cgPhone}
                      onChange={(e) => setCgPhone(e.target.value)}
                    />
                    <Input
                      label="Relationship"
                      placeholder="e.g. Son, Daughter, Spouse"
                      value={cgRel}
                      onChange={(e) => setCgRel(e.target.value)}
                    />
                  </div>
                )}

                <Button onClick={handleSaveCalling} loading={savingCalling} className="w-full" size="lg">
                  Save Calling &amp; Caregiver Settings
                </Button>
              </GlassCard>
            </div>
          )}

          {tab === 'caretaker' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <GlassCard variant="peach" className="space-y-5 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-800">Caretaker PIN &amp; Sharing</h2>
                    <p className="text-xs text-slate-600">
                      Patient ID: <span className="font-mono font-bold">{ctStatus?.patient_id || user?.patient_id}</span>
                    </p>
                  </div>
                  <Badge tone={ctStatus?.access_enabled ? 'emerald' : 'slate'}>
                    {ctStatus?.access_enabled ? 'Access Active' : 'Disabled'}
                  </Badge>
                </div>

                {newPin && (
                  <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-amber-800">
                          One-Time PIN (Shown Once)
                        </p>
                        <p className="mt-1 font-mono text-2xl font-bold tracking-[0.25em] text-amber-950">
                          {pinVisible ? newPin : '••••••'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setPinVisible((v) => !v)}
                          icon={pinVisible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        >
                          {pinVisible ? 'Hide' : 'Reveal'}
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => {
                            const shareText = `MediSync Caregiver Access\nPatient ID: ${
                              ctStatus?.patient_id || user?.patient_id
                            }\nPIN: ${newPin}`;
                            navigator.clipboard?.writeText(shareText);
                            showToast('Patient ID & PIN copied!', 'success');
                          }}
                          icon={<Copy className="h-3.5 w-3.5" />}
                        >
                          Copy
                        </Button>
                        {(['WhatsApp', 'SMS'] as const).map((channel) => (
                          <Button
                            key={channel}
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              const text = encodeURIComponent(
                                `MediSync Caregiver Access\nPatient ID: ${
                                  ctStatus?.patient_id || user?.patient_id
                                }\nPIN: ${newPin}`,
                              );
                              window.open(
                                channel === 'WhatsApp' ? `https://wa.me/?text=${text}` : `sms:?body=${text}`,
                                '_blank',
                                'noopener',
                              );
                            }}
                          >
                            {channel}
                          </Button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input
                    label="Caretaker Name"
                    placeholder="e.g. Meera"
                    value={ctNameInput}
                    onChange={(e) => setCtNameInput(e.target.value)}
                  />
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Relationship
                    </label>
                    <select
                      value={ctRelInput}
                      onChange={(e) => setCtRelInput(e.target.value)}
                      className="min-h-[44px] w-full rounded-2xl border border-slate-200/80 bg-card/80 px-4 text-sm text-slate-800"
                    >
                      {RELATIONSHIPS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <Button
                    onClick={handleGeneratePin}
                    loading={ctBusy}
                    icon={<RefreshCw className="h-4 w-4" />}
                  >
                    {ctStatus?.has_caretaker_pin ? 'Regenerate 6-Digit PIN' : 'Generate 6-Digit PIN'}
                  </Button>
                  {ctStatus?.has_caretaker_pin && (
                    <Button
                      variant="danger"
                      onClick={handleRevokeCt}
                      loading={ctBusy}
                      icon={<Trash2 className="h-4 w-4" />}
                    >
                      Revoke All Access
                    </Button>
                  )}
                </div>

                <form
                  onSubmit={handleSetManualPin}
                  className="flex flex-wrap items-end gap-2 border-t border-amber-200/70 pt-4"
                >
                  <div className="flex-1 min-w-[180px]">
                    <Input
                      label="Or Set Custom 4–6 Digit PIN"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="123456"
                      value={manualPin}
                      onChange={(e) => setManualPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    />
                  </div>
                  <Button type="submit" variant="secondary" loading={ctBusy}>
                    Set Custom PIN
                  </Button>
                </form>
              </GlassCard>

              <GlassCard className="space-y-4 lg:col-span-5">
                <h3 className="text-base font-bold text-slate-800">Access Controls &amp; Activity</h3>

                <label className="glass-surface-subtle flex cursor-pointer items-center justify-between rounded-2xl px-4 py-3 text-sm">
                  <span className="font-semibold text-slate-800">Caretaker Login Active</span>
                  <input
                    type="checkbox"
                    checked={Boolean(ctStatus?.access_enabled)}
                    onChange={(e) => handleToggleCt(e.target.checked)}
                    className="h-4 w-4 accent-teal-600"
                  />
                </label>

                <div className="glass-surface-subtle space-y-2 rounded-2xl p-4 text-xs text-slate-600">
                  <p>
                    <span className="font-bold text-slate-800">Sessions:</span>{' '}
                    {ctStatus?.session_count ?? 0}
                  </p>
                  <p>
                    <span className="font-bold text-slate-800">PIN Version:</span> v
                    {ctStatus?.pin_version ?? 0}
                  </p>
                  <p>
                    <span className="font-bold text-slate-800">Last Login:</span>{' '}
                    {ctStatus?.last_login ? new Date(ctStatus.last_login).toLocaleString() : 'Never'}
                  </p>
                </div>

                <div className="space-y-1.5 text-xs text-slate-600">
                  <p className="font-bold text-slate-800">Security Rules:</p>
                  <p>• Caretakers can only view doses, adherence, and prescriptions (read-only).</p>
                  <p>• 5 failed PIN attempts trigger a 5-minute lockout.</p>
                  <p>• Sessions auto-lock after 5 minutes of browser inactivity.</p>
                </div>
              </GlassCard>
            </div>
          )}

          {tab === 'privacy' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <GlassCard variant="blue" className="space-y-4">
                <div className="flex items-center gap-2">
                  <Lock className="h-5 w-5 text-sky-700" />
                  <h2 className="text-base font-bold text-slate-800">Your Health Data</h2>
                </div>
                <p className="text-sm text-slate-600">
                  Download a complete JSON snapshot of your profile, prescriptions, today&apos;s pillbox, and adherence analytics.
                </p>
                <div className="flex flex-wrap gap-3">
                  <Button
                    onClick={handleExportData}
                    loading={exporting}
                    icon={<Download className="h-4 w-4" />}
                  >
                    Export My Data (JSON)
                  </Button>
                  <Link href="/patient/privacy-policy">
                    <Button variant="secondary" icon={<FileText className="h-4 w-4" />}>
                      Read Privacy Policy
                    </Button>
                  </Link>
                </div>
              </GlassCard>

              <GlassCard variant="rose" className="space-y-4">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-5 w-5 text-rose-600" />
                  <h2 className="text-base font-bold text-rose-950">Account Controls</h2>
                </div>
                <p className="text-sm text-rose-800">
                  You can sign out at any time or submit a permanent account deletion request.
                </p>
                <div className="flex flex-wrap gap-3">
                  <Button variant="danger" onClick={handleDeleteAccount}>
                    Request Account Deletion
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      logout();
                      router.replace('/login');
                    }}
                  >
                    Sign Out
                  </Button>
                </div>
              </GlassCard>
            </div>
          )}
        </div>

        {/* Edit Profile Modal */}
        <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit Health Profile">
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <Input
              label="Full Name *"
              value={editForm.name}
              onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
            />
            <Input
              label="Phone Number"
              type="tel"
              value={editForm.phone}
              onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Age"
                type="number"
                value={editForm.age}
                onChange={(e) => setEditForm({ ...editForm, age: e.target.value })}
              />
              <Input
                label="Weight (kg)"
                type="number"
                step="0.1"
                value={editForm.weight}
                onChange={(e) => setEditForm({ ...editForm, weight: e.target.value })}
              />
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-semibold text-slate-700">Gender</span>
              <div className="grid grid-cols-3 gap-2">
                {GENDERS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setEditForm({ ...editForm, gender: g.toLowerCase() })}
                    className={`rounded-xl border py-2 text-xs font-bold ${
                      editForm.gender.toLowerCase() === g.toLowerCase()
                        ? 'border-teal-600 bg-teal-600 text-white'
                        : 'border-slate-200 bg-card text-slate-600'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-semibold text-slate-700">Blood Group</span>
              <div className="flex flex-wrap gap-1.5">
                {BLOOD_GROUPS.map((bg) => (
                  <button
                    key={bg}
                    type="button"
                    onClick={() => setEditForm({ ...editForm, blood_group: bg })}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${
                      editForm.blood_group === bg
                        ? 'border-rose-500 bg-rose-50 text-rose-800'
                        : 'border-slate-200 bg-card text-slate-600'
                    }`}
                  >
                    {bg}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setEditOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={savingProfile}>
                Save Changes
              </Button>
            </div>
          </form>
        </Modal>

        {/* Caregiver View Switch Modal */}
        <Modal
          open={cgSwitchOpen}
          onClose={() => setCgSwitchOpen(false)}
          title="Switch to Caregiver View"
          subtitle="Enter your 4–6 digit Caretaker PIN"
        >
          <form onSubmit={handleSwitchCaregiver} className="space-y-4">
            <Input
              label="Caretaker PIN"
              type="password"
              inputMode="numeric"
              maxLength={6}
              placeholder="••••••"
              value={cgPin}
              onChange={(e) => setCgPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="text-center font-mono text-lg tracking-[0.4em]"
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setCgSwitchOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={verifyingSwitch}>
                Access Caregiver View
              </Button>
            </div>
          </form>
        </Modal>

        {/* Calling Phone OTP Modal */}
        <Modal
          open={otpModalOpen}
          onClose={() => setOtpModalOpen(false)}
          title="Verify Phone Number"
          subtitle={`Enter the 6-digit OTP sent to ${callPhone}`}
        >
          <form onSubmit={handleVerifyCallingOtp} className="space-y-4">
            <Input
              label="6-Digit OTP"
              inputMode="numeric"
              maxLength={6}
              placeholder="123456"
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="text-center font-mono text-lg tracking-[0.4em]"
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setOtpModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={otpBusy}>
                Verify OTP
              </Button>
            </div>
          </form>
        </Modal>
      </AppShell>
    </RequireRole>
  );
}

export default function PatientProfilePage() {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <PatientProfileInner />
    </Suspense>
  );
}
