'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  FileText,
  Inbox,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { apiDoctorGetInbox, apiDoctorGetPatientThread, apiDoctorSendReply } from '@/lib/api';
import { useLiveThread, useRealtime } from '@/context/RealtimeContext';
import { useToast } from '@/context/ToastContext';
import { chatTime } from '@/lib/chatTime';
import type { ChatMessage, DoctorInboxThread } from '@/types';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { GlassCard } from '@/components/ui/GlassCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { EmptyState } from '@/components/ui/EmptyState';

type Category = 'chats' | 'alerts' | 'emergencies';

function classifyThread(msg: string): Category {
  const upper = (msg || '').toUpperCase();
  if (/\[URGENT|CRITICAL|EMERGENCY|SOS/.test(upper)) return 'emergencies';
  if (/\[WARNING|\[INFO|\[ALERT|MISSED/.test(upper)) return 'alerts';
  return 'chats';
}

function DoctorInboxInner() {
  const searchParams = useSearchParams();
  const { subscribe } = useRealtime();
  const { showToast } = useToast();

  const paramPatientId = searchParams.get('patientId');

  const [threads, setThreads] = useState<DoctorInboxThread[]>([]);
  const [loadingInbox, setLoadingInbox] = useState(true);
  const [category, setCategory] = useState<Category>('chats');
  const [search, setSearch] = useState('');

  const [selectedId, setSelectedId] = useState<string | null>(paramPatientId);
  // Messages are stored with their patient, so one patient's chat never shows under another
  const [thread, setThread] = useState<{ id: string; messages: ChatMessage[]; failed?: boolean } | null>(null);
  const messages = useMemo(() => (thread && thread.id === selectedId ? thread.messages : []), [thread, selectedId]);
  const loadingThread = Boolean(selectedId) && thread?.id !== selectedId;
  const selectedRef = useRef(selectedId);

  useEffect(() => {
    selectedRef.current = selectedId;
  }, [selectedId]);
  const [replyInput, setReplyInput] = useState('');
  const [sending, setSending] = useState(false);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadInbox = useCallback(async (silent = false) => {
    if (!silent) setLoadingInbox(true);
    try {
      const res = await apiDoctorGetInbox();
      const list = res.threads || [];
      setThreads(list);
      setSelectedId((prev) => prev || list[0]?.patient_id || null);
    } catch (err) {
      if (!silent) {
        showToast(err instanceof Error ? err.message : 'Failed to load inbox.', 'error');
      }
    } finally {
      if (!silent) setLoadingInbox(false);
    }
  }, [showToast]);

  const loadThread = useCallback(async () => {
    if (!selectedId) return;
    try {
      const res = await apiDoctorGetPatientThread(selectedId);
      if (selectedRef.current !== selectedId) return; // the doctor has moved on
      setThread({ id: selectedId, messages: res.messages || [] });
      loadInbox(true); // opening a chat marks it read
    } catch {
      setThread((prev) => (prev?.id === selectedId ? prev : { id: selectedId, messages: [], failed: true }));
    }
  }, [selectedId, loadInbox]);

  useEffect(() => {
    void Promise.resolve().then(() => loadInbox());
  }, [loadInbox]);

  useEffect(() => {
    if (paramPatientId) {
      Promise.resolve().then(() => setSelectedId(paramPatientId));
    }
  }, [paramPatientId]);

  useEffect(() => {
    if (selectedId) {
      void Promise.resolve().then(() => loadThread());
    }
  }, [selectedId, loadThread]);

  useEffect(() => {
    return subscribe(() => {
      loadInbox(true);
    });
  }, [subscribe, loadInbox]);

  useLiveThread(selectedId, loadThread);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const unreadByCat = useMemo(() => {
    const counts = { chats: 0, alerts: 0, emergencies: 0 };
    threads.forEach((t) => {
      const c = classifyThread(t.latest_message);
      counts[c] += t.unread_count || 0;
    });
    return counts;
  }, [threads]);

  const filteredThreads = useMemo(() => {
    return threads.filter((t) => {
      if (classifyThread(t.latest_message) !== category) return false;
      if (search.trim()) {
        return t.patient_name.toLowerCase().includes(search.trim().toLowerCase());
      }
      return true;
    });
  }, [threads, category, search]);

  const activeThread = threads.find((t) => t.patient_id === selectedId);

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !replyInput.trim() || sending) return;
    const text = replyInput.trim();
    setReplyInput('');
    setSending(true);
    try {
      const res = await apiDoctorSendReply(selectedId, text);
      if (selectedRef.current === selectedId) setThread({ id: selectedId, messages: res.messages || [] });
      loadInbox(true);
    } catch (err) {
      if (selectedRef.current === selectedId) setReplyInput(text);
      showToast(err instanceof Error ? err.message : 'Could not send reply.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <RequireRole allowedRoles={['doctor']}>
      <AppShell
        title="Patient Inbox"
        subtitle="Secure real-time messaging for assigned patients"
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => loadInbox()}
            icon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Refresh
          </Button>
        }
      >
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Thread List */}
          <GlassCard className="flex h-[calc(100vh-12rem)] min-h-[520px] flex-col gap-3 lg:col-span-5">
            <Input
              placeholder="Search patient…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              leftIcon={<Search className="h-4 w-4" />}
            />

            <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-100/80 p-1">
              {(
                [
                  { id: 'chats', label: 'Chats', count: unreadByCat.chats },
                  { id: 'alerts', label: 'Alerts', count: unreadByCat.alerts },
                  { id: 'emergencies', label: 'Emergency', count: unreadByCat.emergencies },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategory(tab.id)}
                  className={`flex items-center justify-center gap-1 rounded-xl py-1.5 text-xs font-bold transition ${
                    category === tab.id
                      ? tab.id === 'emergencies'
                        ? 'bg-rose-600 text-white'
                        : 'bg-sky-600 text-white'
                      : 'text-slate-600'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.count > 0 && (
                    <span className="rounded-full bg-rose-500 px-1.5 text-xs font-medium text-white">
                      {tab.count}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {category === 'emergencies' && (
              <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>Emergency channel — respond immediately</span>
              </div>
            )}

            <div className="flex-1 space-y-2 overflow-y-auto pr-1">
              {loadingInbox ? (
                <p className="py-8 text-center text-xs text-slate-400">Loading threads…</p>
              ) : filteredThreads.length === 0 ? (
                <EmptyState
                  icon={<Inbox className="h-5 w-5" />}
                  title="No threads here"
                  description="No patient conversations in this category."
                  compact
                />
              ) : (
                filteredThreads.map((t) => {
                  const selected = selectedId === t.patient_id;
                  return (
                    <button
                      key={t.patient_id}
                      type="button"
                      onClick={() => {
                      if (t.patient_id !== selectedId) setReplyInput(''); // never carry a draft to another patient
                      setSelectedId(t.patient_id);
                    }}
                      className={`w-full rounded-2xl border p-3.5 text-left transition ${
                        selected
                          ? 'border-sky-500 bg-sky-50/90 shadow-xs'
                          : 'border-slate-200/70 bg-card/70 hover:bg-card'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-800">{t.patient_name}</span>
                        <div className="flex items-center gap-1.5">
                          {t.unread_count > 0 && <Badge tone="rose">{t.unread_count}</Badge>}
                          <span className="text-xs text-slate-400">
                            {chatTime(t.timestamp)}
                          </span>
                        </div>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-600">{t.latest_message}</p>
                    </button>
                  );
                })
              )}
            </div>
          </GlassCard>

          {/* Right Conversation */}
          <GlassCard
            variant="strong"
            padding="none"
            className="flex h-[calc(100vh-12rem)] min-h-[520px] flex-col overflow-hidden lg:col-span-7"
          >
            {selectedId ? (
              <>
                <div className="flex items-center justify-between border-b border-slate-200/70 bg-sky-50/60 px-5 py-3.5">
                  <div>
                    <h2 className="text-base font-bold text-slate-800">
                      {activeThread?.patient_name || 'Patient Thread'}
                    </h2>
                    <p className="font-mono text-xs text-slate-500">ID: {selectedId.slice(-8)}</p>
                  </div>
                  <Link href={`/doctor/patients/${encodeURIComponent(selectedId)}`}>
                    <Button variant="secondary" size="sm">
                      Open Patient Chart
                    </Button>
                  </Link>
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto p-5">
                  {loadingThread ? (
                    <p className="py-10 text-center text-sm text-slate-400">Loading thread…</p>
                  ) : thread?.failed ? (
                    <p className="py-10 text-center text-sm text-rose-600">
                      Could not load this chat. Select the patient again or refresh the page.
                    </p>
                  ) : messages.length === 0 ? (
                    <p className="py-10 text-center text-sm text-slate-400">
                      Start the conversation below.
                    </p>
                  ) : (
                    messages.map((m, i) => {
                      const isDoc = m.sender === 'doctor';
                      const isSys = m.sender === 'system';
                      const isUrgent = /\[URGENT|EMERGENCY|SOS/i.test(m.message || '');

                      if (isSys) {
                        return (
                          <div key={m.id || i} className="flex justify-center">
                            <span className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-1.5 text-xs font-medium text-amber-900">
                              {m.message}
                            </span>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={m.id || i}
                          className={`flex ${isDoc ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm ${
                              isUrgent && !isDoc
                                ? 'border border-rose-200 bg-rose-50 text-rose-900'
                                : isDoc
                                  ? 'rounded-tr-sm bg-sky-600 text-white'
                                  : 'glass-surface-subtle rounded-tl-sm text-slate-800'
                            }`}
                          >
                            {isUrgent && !isDoc && (
                              <div className="mb-1 flex items-center gap-1 text-xs font-bold text-rose-700">
                                <AlertTriangle className="h-3.5 w-3.5" />
                                Urgent
                              </div>
                            )}
                            <p className="whitespace-pre-line break-words">{m.message}</p>
                            <p className="mt-1 text-[10px] opacity-70">{chatTime(m.timestamp)}</p>
                            {m.prescription_id && (
                              <Link
                                href={`/doctor/prescriptions/${encodeURIComponent(m.prescription_id)}`}
                                className="mt-2 inline-flex items-center gap-1 rounded-full bg-card/90 px-2.5 py-0.5 text-xs font-semibold text-teal-800"
                              >
                                <FileText className="h-3 w-3" />
                                View Prescription
                              </Link>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={bottomRef} />
                </div>

                <form
                  onSubmit={handleReply}
                  className="flex items-center gap-2 border-t border-slate-200/70 bg-card/80 p-3.5"
                >
                  <input
                    type="text"
                    maxLength={2000}
                    value={replyInput}
                    onChange={(e) => setReplyInput(e.target.value)}
                    placeholder="Write a clinical reply…"
                    className="h-11 flex-1 rounded-2xl border border-slate-200 bg-card px-4 text-sm focus:border-sky-600 focus:outline-none"
                  />
                  <Button
                    type="submit"
                    variant="blue"
                    loading={sending}
                    disabled={!replyInput.trim()}
                    icon={<Send className="h-4 w-4" />}
                  >
                    Reply
                  </Button>
                </form>
              </>
            ) : (
              <div className="flex flex-1 items-center justify-center p-6">
                <EmptyState
                  icon={<Inbox className="h-6 w-6" />}
                  title="Select a patient conversation"
                  description="Choose a thread from the left panel to read messages and reply."
                />
              </div>
            )}
          </GlassCard>
        </div>
      </AppShell>
    </RequireRole>
  );
}

export default function DoctorInboxPage() {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <DoctorInboxInner />
    </Suspense>
  );
}
