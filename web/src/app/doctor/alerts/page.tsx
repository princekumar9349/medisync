'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CheckCheck,
  Megaphone,
  RefreshCw,
  Send,
  ShieldAlert,
} from 'lucide-react';
import {
  apiAcceptEmergency,
  apiBroadcastAlert,
  apiGetActiveEmergencies,
  apiGetNotifications,
  apiMarkNotificationsRead,
  apiResolveEmergency,
} from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import type { AppNotification, EmergencyRecord } from '@/types';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { GlassCard } from '@/components/ui/GlassCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Input';
import { ListSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';

export default function DoctorAlertsPage() {
  const { showToast, confirm } = useToast();

  const [tab, setTab] = useState<'inbox' | 'broadcast'>('inbox');
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [emergencies, setEmergencies] = useState<EmergencyRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [severity, setSeverity] = useState<'info' | 'warning' | 'urgent'>('info');
  const [msg, setMsg] = useState('');
  const [sending, setSending] = useState(false);
  const [history, setHistory] = useState<
    Array<{ id: string; severity: string; message: string; time: string }>
  >([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [nRes, eRes] = await Promise.allSettled([
        apiGetNotifications(50, 0, null, false),
        apiGetActiveEmergencies(),
      ]);
      if (nRes.status === 'fulfilled') {
        setNotifications(nRes.value.notifications || []);
        setUnread(nRes.value.unread || 0);
      }
      if (eRes.status === 'fulfilled') {
        setEmergencies(eRes.value.emergencies || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  const handleMarkRead = async (id: string) => {
    setNotifications((p) => p.map((n) => (n.id === id ? { ...n, read: true } : n)));
    setUnread((u) => Math.max(0, u - 1));
    apiMarkNotificationsRead([id], false).catch(() => {});
  };

  const handleMarkAll = async () => {
    setNotifications((p) => p.map((n) => ({ ...n, read: true })));
    setUnread(0);
    await apiMarkNotificationsRead([], true).catch(() => {});
    showToast('All notifications marked as read.', 'success');
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msg.trim() || msg.length > 300) return;
    setSending(true);
    try {
      const formatted = `[${severity.toUpperCase()} ALERT] ${msg.trim()}`;
      const res = await apiBroadcastAlert(formatted, severity);
      setHistory((p) => [
        {
          id: String(Date.now()),
          severity,
          message: msg.trim(),
          time: new Date().toLocaleTimeString(),
        },
        ...p,
      ]);
      setMsg('');
      showToast(res.message || 'Broadcast sent to all assigned patients!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Broadcast failed.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleAcceptEm = async (id: string) => {
    try {
      await apiAcceptEmergency(id);
      showToast('Emergency accepted.', 'success');
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to accept emergency.', 'error');
    }
  };

  const handleResolveEm = async (id: string) => {
    const ok = await confirm({
      title: 'Resolve SOS Alert?',
      message: 'Mark this active emergency as resolved.',
      confirmLabel: 'Resolve',
    });
    if (!ok) return;
    try {
      await apiResolveEmergency(id, 'Resolved from Doctor Alerts');
      showToast('Emergency resolved.', 'success');
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to resolve emergency.', 'error');
    }
  };

  return (
    <RequireRole allowedRoles={['doctor']}>
      <AppShell
        title="Notifications & Broadcast Alerts"
        subtitle={`${unread} unread notification(s) · ${emergencies.length} active emergency alert(s)`}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={load} icon={<RefreshCw className="h-3.5 w-3.5" />}>
              Refresh
            </Button>
            {tab === 'inbox' && unread > 0 && (
              <Button size="sm" variant="blue" onClick={handleMarkAll} icon={<CheckCheck className="h-4 w-4" />}>
                Mark All Read
              </Button>
            )}
          </div>
        }
      >
        <div className="space-y-6">
          {emergencies.length > 0 && (
            <GlassCard variant="rose" className="space-y-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-rose-600" />
                <h2 className="text-base font-bold text-rose-950">Active Patient Emergencies</h2>
              </div>
              {emergencies.map((em) => (
                <div
                  key={em.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/85 p-3.5"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-800">{em.patient_name}</p>
                    <p className="text-xs text-slate-600">{em.note}</p>
                  </div>
                  <div className="flex gap-2">
                    {em.status === 'pending' && (
                      <Button size="sm" variant="danger" onClick={() => handleAcceptEm(em.id)}>
                        Accept
                      </Button>
                    )}
                    <Button size="sm" variant="secondary" onClick={() => handleResolveEm(em.id)}>
                      Resolve
                    </Button>
                  </div>
                </div>
              ))}
            </GlassCard>
          )}

          <div className="glass-surface-subtle inline-flex rounded-2xl p-1">
            <button
              type="button"
              onClick={() => setTab('inbox')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
                tab === 'inbox' ? 'bg-sky-700 text-white' : 'text-slate-600'
              }`}
            >
              <Bell className="h-4 w-4" />
              Inbox ({unread})
            </button>
            <button
              type="button"
              onClick={() => setTab('broadcast')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
                tab === 'broadcast' ? 'bg-sky-700 text-white' : 'text-slate-600'
              }`}
            >
              <Megaphone className="h-4 w-4" />
              Send Broadcast Alert
            </button>
          </div>

          {tab === 'inbox' ? (
            loading ? (
              <ListSkeleton rows={4} />
            ) : notifications.length === 0 ? (
              <EmptyState
                icon={<Bell className="h-6 w-6" />}
                title="No notifications"
                description="Alerts and patient updates will appear here."
              />
            ) : (
              <div className="space-y-3">
                {notifications.map((n) => (
                  <GlassCard
                    key={n.id}
                    interactive={!n.read}
                    padding="sm"
                    variant={n.severity === 'critical' ? 'rose' : !n.read ? 'blue' : 'default'}
                    onClick={() => !n.read && handleMarkRead(n.id)}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          {!n.read && <span className="h-2 w-2 rounded-full bg-sky-600" />}
                          <h3 className="text-sm font-bold text-slate-800">{n.title}</h3>
                        </div>
                        <p className="mt-1 text-xs text-slate-600">{n.body}</p>
                      </div>
                      <span className="shrink-0 text-xs text-slate-400">
                        {new Date(n.created_at).toLocaleString()}
                      </span>
                    </div>
                  </GlassCard>
                ))}
              </div>
            )
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <GlassCard className="lg:col-span-7">
                <form onSubmit={handleBroadcast} className="space-y-4">
                  <h2 className="text-base font-bold text-slate-800">
                    Broadcast to All Assigned Patients
                  </h2>
                  <div>
                    <span className="mb-2 block text-xs font-semibold text-slate-700">Severity</span>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'info', label: 'INFO', tone: 'bg-sky-700' },
                          { id: 'warning', label: 'WARNING', tone: 'bg-amber-600' },
                          { id: 'urgent', label: 'URGENT', tone: 'bg-rose-600' },
                        ] as const
                      ).map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setSeverity(s.id)}
                          className={`rounded-2xl py-2.5 text-xs font-bold transition ${
                            severity === s.id
                              ? `${s.tone} text-white shadow-xs`
                              : 'bg-white/80 text-slate-600 hover:bg-white'
                          }`}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <Textarea
                    label={`Alert Message (${msg.length}/300)`}
                    rows={4}
                    maxLength={300}
                    placeholder="e.g. Clinic hours updated tomorrow due to vaccination drive."
                    value={msg}
                    onChange={(e) => setMsg(e.target.value)}
                  />

                  <Button
                    type="submit"
                    variant="blue"
                    size="lg"
                    loading={sending}
                    disabled={!msg.trim() || msg.length > 300}
                    icon={<Send className="h-4 w-4" />}
                    className="w-full"
                  >
                    Send Broadcast Alert
                  </Button>
                </form>
              </GlassCard>

              <GlassCard variant="blue" className="space-y-3 lg:col-span-5">
                <h3 className="text-base font-bold text-slate-800">Session Broadcast Log</h3>
                {history.length === 0 ? (
                  <p className="text-xs text-slate-500">Broadcasts sent in this session appear here.</p>
                ) : (
                  history.map((h) => (
                    <div key={h.id} className="glass-surface-subtle rounded-2xl p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <Badge tone={h.severity === 'urgent' ? 'rose' : h.severity === 'warning' ? 'amber' : 'blue'}>
                          {h.severity.toUpperCase()}
                        </Badge>
                        <span className="text-slate-400">{h.time}</span>
                      </div>
                      <p className="mt-1.5 text-slate-700">{h.message}</p>
                    </div>
                  ))
                )}
              </GlassCard>
            </div>
          )}
        </div>
      </AppShell>
    </RequireRole>
  );
}
