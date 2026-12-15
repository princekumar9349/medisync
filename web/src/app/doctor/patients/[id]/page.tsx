'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  Activity,
  ArrowLeft,
  CalendarPlus,
  Edit3,
  FilePlus2,
  History,
  MessageSquare,
  Pill,
  Plus,
  Send,
  Sparkles,
  StickyNote,
  Trash2,
} from 'lucide-react';
import {
  apiAddClinicalNote,
  apiAddFollowUp,
  apiAddMedicine,
  apiDeleteMedicine,
  apiDoctorGetPatientThread,
  apiDoctorSendReply,
  apiEditMedicine,
  apiGetAuditTrail,
  apiGetClinicalNotes,
  apiGetPatientProfile,
} from '@/lib/api';
import { useLiveThread } from '@/context/RealtimeContext';
import { chatTime } from '@/lib/chatTime';
import { useToast } from '@/context/ToastContext';
import type { ChatMessage, DoctorPatientDetail, PrescriptionMedicine } from '@/types';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { RxListContent } from '@/components/features/RxListContent';
import { ScannedPrescriptions } from '@/components/features/ScannedPrescriptions';
import { GlassCard } from '@/components/ui/GlassCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input, Textarea } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { AdherenceRing } from '@/components/ui/AdherenceRing';
import { AdherenceBarChart, ProgressRow } from '@/components/ui/Charts';
import { DashboardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';

type TabId = 'overview' | 'adherence' | 'medicines' | 'notes' | 'chat' | 'rx' | 'audit';

export default function DoctorPatientDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { showToast, confirm } = useToast();

  const [tab, setTab] = useState<TabId>('overview');
  const [profile, setProfile] = useState<DoctorPatientDetail | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [notes, setNotes] = useState<Array<{ id: string; note: string; is_private: boolean; timestamp: string }>>([]);
  const [auditLogs, setAuditLogs] = useState<Array<{ action: string; detail: string; timestamp: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Medicines add / edit
  const [showAddMed, setShowAddMed] = useState(false);
  const [medForm, setMedForm] = useState<PrescriptionMedicine>({
    name: '',
    dosage: '',
    timing: '',
    morning: true,
    afternoon: false,
    night: false,
    duration: '7 days',
    instructions: '',
    is_critical: false,
  });
  const [editMedIdx, setEditMedIdx] = useState<number | null>(null);
  const [medBusy, setMedBusy] = useState(false);

  // Notes & Chat & Followup
  const [noteInput, setNoteInput] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const [followupModalOpen, setFollowupModalOpen] = useState(false);
  const [followupDate, setFollowupDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  const [followupNote, setFollowupNote] = useState('Routine follow-up check');

  const actualPatientId = profile?.patient_id || params.id;

  const loadThread = useCallback(async () => {
    if (!actualPatientId) return;
    try {
      const res = await apiDoctorGetPatientThread(actualPatientId);
      setMessages(res.messages || []);
    } catch {
      // ignore
    }
  }, [actualPatientId]);

  const loadAll = useCallback(async () => {
    if (!params.id || params.id === 'undefined') {
      setError('Invalid patient ID.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const prof = await apiGetPatientProfile(params.id);
      setProfile(prof);
      const pid = prof.patient_id || params.id;

      const [notesRes, auditRes] = await Promise.allSettled([
        apiGetClinicalNotes(pid),
        apiGetAuditTrail(pid),
      ]);
      if (notesRes.status === 'fulfilled') setNotes(notesRes.value.notes || []);
      if (auditRes.status === 'fulfilled') setAuditLogs(auditRes.value.logs || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load patient profile.');
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    void Promise.resolve().then(() => loadAll());
  }, [loadAll]);

  // Loading the thread marks it as read, so only do it when the doctor opens the chat
  useEffect(() => {
    if (tab === 'chat') void Promise.resolve().then(() => loadThread());
  }, [tab, loadThread]);

  useLiveThread(tab === 'chat' ? actualPatientId : null, loadThread);

  const handleSaveMed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!medForm.name.trim()) {
      showToast('Medicine name is required.', 'warning');
      return;
    }
    setMedBusy(true);
    try {
      if (editMedIdx !== null) {
        await apiEditMedicine({
          ...medForm,
          patient_id: actualPatientId,
          medicine_index: editMedIdx,
        });
        showToast('Medicine updated.', 'success');
      } else {
        await apiAddMedicine({
          ...medForm,
          patient_id: actualPatientId,
        });
        showToast('Medicine added to patient schedule.', 'success');
      }
      setShowAddMed(false);
      setEditMedIdx(null);
      setMedForm({
        name: '',
        dosage: '',
        timing: '',
        morning: true,
        afternoon: false,
        night: false,
        duration: '7 days',
        instructions: '',
        is_critical: false,
      });
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save medicine.', 'error');
    } finally {
      setMedBusy(false);
    }
  };

  const handleDeleteMed = async (idx: number, name: string) => {
    const ok = await confirm({
      title: `Remove ${name}?`,
      message: 'Digital prescription medicines must be stopped inside the Digital Rx viewer instead.',
      confirmLabel: 'Remove Medicine',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await apiDeleteMedicine(actualPatientId, idx);
      showToast('Medicine removed.', 'info');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not remove medicine.', 'error');
    }
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim()) return;
    setSavingNote(true);
    try {
      await apiAddClinicalNote(actualPatientId, noteInput.trim(), true);
      setNoteInput('');
      const res = await apiGetClinicalNotes(actualPatientId);
      setNotes(res.notes || []);
      showToast('Clinical note saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save note.', 'error');
    } finally {
      setSavingNote(false);
    }
  };

  const handleSendChat = async (msgText?: string) => {
    const txt = (msgText ?? chatInput).trim();
    if (!txt || sendingChat) return;
    setSendingChat(true);
    try {
      const res = await apiDoctorSendReply(actualPatientId, txt);
      setMessages(res.messages || []);
      if (!msgText) setChatInput('');
      else showToast('Reminder sent to patient chat.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to send message.', 'error');
    } finally {
      setSendingChat(false);
    }
  };

  const handleScheduleFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiAddFollowUp(actualPatientId, followupNote.trim() || 'Follow-up check', followupDate);
      setFollowupModalOpen(false);
      showToast('Follow-up scheduled.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to schedule follow-up.', 'error');
    }
  };

  if (loading) {
    return (
      <RequireRole allowedRoles={['doctor']}>
        <AppShell title="Patient Chart">
          <DashboardSkeleton />
        </AppShell>
      </RequireRole>
    );
  }

  if (error || !profile) {
    return (
      <RequireRole allowedRoles={['doctor']}>
        <AppShell title="Patient Not Found">
          <EmptyState
            icon={<Activity className="h-6 w-6" />}
            title="Patient chart unavailable"
            description={error || 'Patient not found or not assigned to your panel.'}
            actionLabel="Back to Patients"
            onAction={() => router.push('/doctor/patients')}
          />
        </AppShell>
      </RequireRole>
    );
  }

  const slotTotal =
    (profile.graph_data?.missed_vs_taken?.taken || 0) ||
    1;

  return (
    <RequireRole allowedRoles={['doctor']}>
      <AppShell
        title={profile.name}
        subtitle={`Age ${profile.age} · ${profile.condition}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              tone={
                profile.risk_level === 'high'
                  ? 'rose'
                  : profile.risk_level === 'medium'
                    ? 'amber'
                    : 'emerald'
              }
            >
              {profile.risk_level.toUpperCase()} RISK
            </Badge>
            <Link
              href={`/doctor/prescribe/new?patientId=${encodeURIComponent(
                profile.patient_id,
              )}&patientName=${encodeURIComponent(profile.name)}`}
            >
              <Button variant="blue" size="sm" icon={<FilePlus2 className="h-4 w-4" />}>
                Write Digital Rx
              </Button>
            </Link>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => router.push('/doctor/patients')}
              icon={<ArrowLeft className="h-4 w-4" />}
            >
              Patients
            </Button>
          </div>
        }
      >
        <div className="space-y-6">
          {/* Tabs */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'overview', label: 'Overview' },
                { id: 'adherence', label: 'Adherence' },
                { id: 'medicines', label: `Medicines (${profile.medicines.length})` },
                { id: 'notes', label: `Clinical Notes (${notes.length})` },
                { id: 'chat', label: 'Chat' },
                { id: 'rx', label: 'Digital Rx' },
                { id: 'audit', label: 'Audit Trail' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`rounded-2xl px-4 py-2 text-xs font-bold transition ${
                  tab === t.id
                    ? 'bg-sky-600 text-white shadow-xs'
                    : 'glass-surface-subtle text-slate-600 hover:bg-card'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <GlassCard variant="mint" padding="sm">
                  <p className="text-xs font-semibold text-slate-500">Taken Today</p>
                  <p className="mt-1 text-2xl font-extrabold text-emerald-700">
                    {profile.adherence_stats.today_taken}
                  </p>
                </GlassCard>
                <GlassCard variant="rose" padding="sm">
                  <p className="text-xs font-semibold text-slate-500">Missed Today</p>
                  <p className="mt-1 text-2xl font-extrabold text-rose-700">
                    {profile.adherence_stats.today_missed}
                  </p>
                </GlassCard>
                <GlassCard variant="blue" padding="sm">
                  <p className="text-xs font-semibold text-slate-500">Weekly Adherence</p>
                  <p className="mt-1 text-2xl font-extrabold text-sky-700">
                    {profile.adherence_stats.weekly_percentage}%
                  </p>
                </GlassCard>
              </div>

              {profile.adherence_stats.missed_medicines_today?.length > 0 && (
                <GlassCard variant="rose">
                  <p className="text-xs font-bold uppercase text-rose-900">Missed Medicines Today</p>
                  <p className="mt-1 text-sm font-semibold text-rose-800">
                    {profile.adherence_stats.missed_medicines_today.join(', ')}
                  </p>
                </GlassCard>
              )}

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <GlassCard variant="lavender" className="space-y-3 lg:col-span-6">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-violet-700" />
                    <h3 className="text-base font-bold text-slate-800">AI Adherence Insights</h3>
                  </div>
                  {(profile.recommendations || []).map((rec, i) => (
                    <div
                      key={i}
                      className="glass-surface-subtle rounded-2xl px-3.5 py-2.5 text-sm text-slate-700"
                    >
                      {rec}
                    </div>
                  ))}
                </GlassCard>

                <GlassCard className="space-y-4 lg:col-span-6">
                  <h3 className="text-base font-bold text-slate-800">Recent Symptoms &amp; Actions</h3>
                  <div className="flex flex-wrap gap-2">
                    {profile.symptoms.map((sym, i) => (
                      <Badge key={i} tone={sym === 'None reported' ? 'slate' : 'amber'}>
                        {sym}
                      </Badge>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2.5 pt-2">
                    <Button
                      size="sm"
                      variant="blue"
                      onClick={() =>
                        handleSendChat(
                          'Friendly reminder from your doctor: please remember to take your scheduled medicines on time today.',
                        )
                      }
                      icon={<Send className="h-3.5 w-3.5" />}
                    >
                      Send Missed Dose Reminder
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setFollowupModalOpen(true)}
                      icon={<CalendarPlus className="h-3.5 w-3.5" />}
                    >
                      Schedule Follow-up
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setTab('chat')}
                      icon={<MessageSquare className="h-3.5 w-3.5" />}
                    >
                      Open Chat
                    </Button>
                  </div>
                </GlassCard>
              </div>
            </div>
          )}

          {tab === 'adherence' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <GlassCard className="lg:col-span-5">
                <h3 className="text-base font-bold text-slate-800">Slot Breakdown</h3>
                <div className="mt-4 flex justify-center">
                  <AdherenceRing percentage={profile.adherence_stats.weekly_percentage} label="7-Day Avg" />
                </div>
                <div className="mt-5 space-y-3">
                  <ProgressRow
                    label="Morning"
                    percentage={Math.round(
                      ((profile.graph_data?.time_slot_adherence?.morning || 0) / slotTotal) * 100,
                    )}
                    tone="teal"
                  />
                  <ProgressRow
                    label="Afternoon"
                    percentage={Math.round(
                      ((profile.graph_data?.time_slot_adherence?.afternoon || 0) / slotTotal) * 100,
                    )}
                    tone="amber"
                  />
                  <ProgressRow
                    label="Night"
                    percentage={Math.round(
                      ((profile.graph_data?.time_slot_adherence?.night || 0) / slotTotal) * 100,
                    )}
                    tone="lavender"
                  />
                </div>
              </GlassCard>

              <GlassCard className="lg:col-span-7">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-slate-800">7-Day Daily Adherence</h3>
                  <div className="flex gap-2">
                    <Badge tone="emerald">
                      Taken: {profile.graph_data?.missed_vs_taken?.taken ?? 0}
                    </Badge>
                    <Badge tone="rose">
                      Missed: {profile.graph_data?.missed_vs_taken?.missed ?? 0}
                    </Badge>
                  </div>
                </div>
                <div className="mt-4">
                  <AdherenceBarChart
                    data={(profile.graph_data?.daily_adherence || []).map((d) => ({
                      label: d.day,
                      percentage: d.percentage,
                    }))}
                  />
                </div>
              </GlassCard>
            </div>
          )}

          {tab === 'medicines' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-800">Active Prescriptions</h3>
                <Button
                  size="sm"
                  variant="blue"
                  onClick={() => {
                    setEditMedIdx(null);
                    setShowAddMed((s) => !s);
                  }}
                  icon={<Plus className="h-4 w-4" />}
                >
                  {showAddMed ? 'Close Form' : 'Add Medicine'}
                </Button>
              </div>

              {showAddMed && (
                <GlassCard variant="blue">
                  <form onSubmit={handleSaveMed} className="space-y-4">
                    <h4 className="text-sm font-bold text-slate-800">
                      {editMedIdx !== null ? 'Edit Medicine' : 'Add Medicine to Patient Schedule'}
                    </h4>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <Input
                        label="Medicine Name *"
                        value={medForm.name}
                        onChange={(e) => setMedForm({ ...medForm, name: e.target.value })}
                      />
                      <Input
                        label="Dosage"
                        placeholder="e.g. 500 mg"
                        value={medForm.dosage || ''}
                        onChange={(e) => setMedForm({ ...medForm, dosage: e.target.value })}
                      />
                      <Input
                        label="Duration"
                        placeholder="e.g. 7 days"
                        value={medForm.duration || ''}
                        onChange={(e) => setMedForm({ ...medForm, duration: e.target.value })}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-4">
                      {(
                        [
                          ['morning', 'Morning'],
                          ['afternoon', 'Afternoon'],
                          ['night', 'Night'],
                          ['is_critical', 'Critical Dose'],
                        ] as const
                      ).map(([k, lbl]) => (
                        <label key={k} className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                          <input
                            type="checkbox"
                            checked={Boolean(medForm[k])}
                            onChange={(e) => setMedForm({ ...medForm, [k]: e.target.checked })}
                            className="h-4 w-4 accent-sky-700"
                          />
                          {lbl}
                        </label>
                      ))}
                    </div>
                    <Input
                      label="Instructions"
                      placeholder="e.g. After food"
                      value={medForm.instructions || ''}
                      onChange={(e) => setMedForm({ ...medForm, instructions: e.target.value })}
                    />
                    <div className="flex justify-end gap-2">
                      <Button variant="secondary" size="sm" onClick={() => setShowAddMed(false)}>
                        Cancel
                      </Button>
                      <Button type="submit" variant="blue" size="sm" loading={medBusy}>
                        Save Medicine
                      </Button>
                    </div>
                  </form>
                </GlassCard>
              )}

              {profile.medicines.length === 0 ? (
                <EmptyState
                  icon={<Pill className="h-6 w-6" />}
                  title="No active medicines"
                  description="Add a medicine above or issue a full digital prescription."
                />
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {profile.medicines.map((med, idx) => (
                    <GlassCard key={`${med.name}-${idx}`} padding="sm">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-base font-bold text-slate-800">{med.name}</h4>
                            {med.is_critical && <Badge tone="rose">CRITICAL</Badge>}
                            {med.rx_index !== undefined && <Badge tone="blue">Digital Rx</Badge>}
                          </div>
                          <p className="mt-1 text-xs text-slate-600">
                            {[
                              med.dosage,
                              [
                                med.morning ? 'Morning' : null,
                                med.afternoon ? 'Afternoon' : null,
                                med.night ? 'Night' : null,
                              ]
                                .filter(Boolean)
                                .join(' / ') || med.timing,
                              med.duration,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                          {med.instructions && (
                            <p className="mt-1 text-xs text-slate-500">{med.instructions}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          {med.rx_index === undefined && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditMedIdx(idx);
                                  setMedForm({ ...med });
                                  setShowAddMed(true);
                                }}
                                className="rounded-xl p-1.5 text-slate-400 hover:bg-sky-50 hover:text-sky-700"
                                aria-label={`Edit ${med.name}`}
                              >
                                <Edit3 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteMed(idx, med.name)}
                                className="rounded-xl p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                aria-label={`Delete ${med.name}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </GlassCard>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'notes' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <GlassCard className="lg:col-span-5">
                <form onSubmit={handleSaveNote} className="space-y-4">
                  <div className="flex items-center gap-2">
                    <StickyNote className="h-4 w-4 text-sky-700" />
                    <h3 className="text-base font-bold text-slate-800">Private Clinical Note</h3>
                  </div>
                  <Textarea
                    rows={4}
                    placeholder="Record private clinical observations…"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                  />
                  <Button type="submit" variant="blue" loading={savingNote} className="w-full">
                    Save Note
                  </Button>
                </form>
              </GlassCard>

              <div className="space-y-3 lg:col-span-7">
                {notes.length === 0 ? (
                  <EmptyState
                    icon={<StickyNote className="h-6 w-6" />}
                    title="No clinical notes yet"
                    description="Notes added here are private to your clinical chart."
                    compact
                  />
                ) : (
                  notes.map((n) => (
                    <GlassCard key={n.id} padding="sm">
                      <p className="text-sm text-slate-800">{n.note}</p>
                      <p className="mt-1.5 text-xs text-slate-400">
                        {new Date(n.timestamp).toLocaleString()}
                      </p>
                    </GlassCard>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'chat' && (
            <GlassCard variant="strong" padding="none" className="flex h-[520px] flex-col overflow-hidden">
              <div className="flex-1 space-y-3 overflow-y-auto p-5">
                {messages.length === 0 ? (
                  <p className="py-12 text-center text-sm text-slate-400">
                    No messages with {profile.name} yet.
                  </p>
                ) : (
                  messages.map((m, idx) => (
                    <div
                      key={m.id || idx}
                      className={`flex ${
                        m.sender === 'doctor'
                          ? 'justify-end'
                          : m.sender === 'system'
                            ? 'justify-center'
                            : 'justify-start'
                      }`}
                    >
                      <div
                        className={`max-w-[80%] rounded-3xl px-4 py-2.5 text-sm ${
                          m.sender === 'doctor'
                            ? 'rounded-tr-sm bg-sky-600 text-white'
                            : m.sender === 'system'
                              ? 'border border-amber-200 bg-amber-50 text-xs text-amber-900'
                              : 'glass-surface-subtle rounded-tl-sm text-slate-800'
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">{m.message}</p>
                        <p className="mt-1 text-[10px] opacity-70">{chatTime(m.timestamp)}</p>
                        {m.prescription_id && (
                          <Link
                            href={`/doctor/prescriptions/${encodeURIComponent(m.prescription_id)}`}
                            className="mt-1 inline-block text-xs font-semibold underline"
                          >
                            View Prescription
                          </Link>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendChat();
                }}
                className="flex items-center gap-2 border-t border-slate-200/70 bg-card/80 p-3.5"
              >
                <input
                  type="text"
                  maxLength={2000}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={`Message ${profile.name}…`}
                  className="h-11 flex-1 rounded-2xl border border-slate-200 bg-card px-4 text-sm focus:border-sky-600 focus:outline-none"
                />
                <Button type="submit" variant="blue" loading={sendingChat} icon={<Send className="h-4 w-4" />}>
                  Send
                </Button>
              </form>
            </GlassCard>
          )}

          {tab === 'rx' && (
            <>
              <RxListContent
                role="doctor"
                patientId={profile.patient_id}
                patientName={profile.name}
                basePath="/doctor/prescriptions"
              />
              <ScannedPrescriptions
                items={profile.scans || []}
                title="Prescriptions scanned by the patient"
              />
            </>
          )}

          {tab === 'audit' && (
            <GlassCard>
              <div className="mb-4 flex items-center gap-2">
                <History className="h-4 w-4 text-sky-700" />
                <h3 className="text-base font-bold text-slate-800">Clinical Audit Trail</h3>
              </div>
              {auditLogs.length === 0 ? (
                <p className="text-sm text-slate-400">No audit entries recorded.</p>
              ) : (
                <div className="space-y-2.5">
                  {auditLogs.map((log, i) => (
                    <div
                      key={i}
                      className="glass-surface-subtle flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-xs"
                    >
                      <div>
                        <span className="font-bold text-slate-800">{log.action}</span>
                        {log.detail && <span className="ml-2 text-slate-600">{log.detail}</span>}
                      </div>
                      <span className="text-slate-400">
                        {new Date(log.timestamp).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </GlassCard>
          )}
        </div>

        {/* Schedule Follow-up Modal */}
        <Modal
          open={followupModalOpen}
          onClose={() => setFollowupModalOpen(false)}
          title="Schedule Follow-up"
          subtitle={profile.name}
        >
          <form onSubmit={handleScheduleFollowup} className="space-y-4">
            <Input
              label="Follow-up Date"
              type="date"
              min={new Date().toISOString().slice(0, 10)}
              value={followupDate}
              onChange={(e) => setFollowupDate(e.target.value)}
            />
            <Textarea
              label="Note"
              rows={3}
              value={followupNote}
              onChange={(e) => setFollowupNote(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setFollowupModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="blue">
                Save Follow-up
              </Button>
            </div>
          </form>
        </Modal>
      </AppShell>
    </RequireRole>
  );
}
