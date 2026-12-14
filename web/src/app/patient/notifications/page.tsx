'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Bell,
  BellRing,
  CheckCheck,
  RefreshCw,
  Send,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import {
  apiGetNotificationPreferences,
  apiGetNotifications,
  apiGetUnreadNotificationCount,
  apiMarkNotificationsRead,
  apiNotificationAnalytics,
  apiSendTestPush,
  apiUpdateNotificationPreferences,
} from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import type { AppNotification, NotificationPreferences } from '@/types';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { GlassCard } from '@/components/ui/GlassCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { ListSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';

const TABS = [
  { id: 'all', label: 'All' },
  { id: 'doctor_message', label: 'Messages' },
  { id: 'medicine', label: 'Reminders' },
  { id: 'ai_warning', label: 'AI Warnings' },
  { id: 'emergency', label: 'Emergency' },
  { id: 'caretaker', label: 'Caretaker' },
] as const;

const ROUTE_MAP: Record<string, string> = {
  DoctorChat: '/patient/chat?tab=doctor',
  Pillbox: '/patient/pillbox',
  Profile: '/patient/profile',
  CaretakerDashboard: '/caretaker',
  Emergency: '/patient/emergency',
  DoctorPatientChat: '/doctor/inbox',
  Alerts: '/doctor/alerts',
};

export default function NotificationsPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [section, setSection] = useState<'inbox' | 'health'>('inbox');
  const [filterType, setFilterType] = useState<string>('all');
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unreadTotal, setUnreadTotal] = useState(0);
  const [byType, setByType] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [testingPush, setTestingPush] = useState(false);
  const [browserPerm, setBrowserPerm] = useState<string>('default');

  useEffect(() => {
    Promise.resolve().then(() => {
      if (typeof Notification !== 'undefined') {
        setBrowserPerm(Notification.permission);
      }
    });
  }, []);

  const loadInbox = useCallback(async () => {
    setLoading(true);
    try {
      const [listRes, countRes] = await Promise.all([
        apiGetNotifications(100, 0, filterType === 'all' ? null : filterType, false),
        apiGetUnreadNotificationCount(),
      ]);
      setItems(listRes.notifications || []);
      setUnreadTotal(listRes.unread || 0);
      setByType(countRes.by_type || {});
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load notifications.', 'error');
    } finally {
      setLoading(false);
    }
  }, [filterType, showToast]);

  const loadPrefs = useCallback(async () => {
    try {
      const p = await apiGetNotificationPreferences();
      setPrefs(p);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadInbox());
  }, [loadInbox]);

  useEffect(() => {
    void Promise.resolve().then(() => loadPrefs());
  }, [loadPrefs]);

  const handleOpenItem = async (item: AppNotification) => {
    if (!item.read) {
      setItems((p) => p.map((n) => (n.id === item.id ? { ...n, read: true } : n)));
      setUnreadTotal((u) => Math.max(0, u - 1));
      apiMarkNotificationsRead([item.id], false).catch(() => {});
      apiNotificationAnalytics(item.id, 'opened').catch(() => {});
    }
    if (item.action_route && ROUTE_MAP[item.action_route]) {
      router.push(ROUTE_MAP[item.action_route]);
    }
  };

  const handleMarkAllRead = async () => {
    setItems((p) => p.map((n) => ({ ...n, read: true })));
    setUnreadTotal(0);
    try {
      await apiMarkNotificationsRead([], true);
      showToast('All notifications marked as read.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update notifications.', 'error');
    }
  };

  const handleSavePrefs = async () => {
    if (!prefs) return;
    setSavingPrefs(true);
    try {
      await apiUpdateNotificationPreferences(prefs);
      showToast('Notification preferences saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save preferences.', 'error');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleTestBrowserNotif = async () => {
    if (typeof Notification === 'undefined') {
      showToast('Browser notifications are not supported in this browser.', 'warning');
      return;
    }
    const perm = await Notification.requestPermission();
    setBrowserPerm(perm);
    if (perm === 'granted') {
      new Notification('MediSync Reminder Check', {
        body: 'Browser alerts are active and ready for dose reminders.',
        icon: '/icon.png',
      });
      showToast('Browser test notification displayed!', 'success');
    } else {
      showToast('Browser notification permission was not granted.', 'warning');
    }
  };

  const handleTestServerPush = async () => {
    setTestingPush(true);
    try {
      const res = await apiSendTestPush();
      showToast(res.message || 'Test push triggered via backend.', 'success');
      loadInbox();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Test push failed.', 'error');
    } finally {
      setTestingPush(false);
    }
  };

  return (
    <RequireRole allowedRoles={['patient']}>
      <AppShell
        title="Notifications & Diagnostics"
        subtitle={`${unreadTotal} unread alert(s)`}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={loadInbox} icon={<RefreshCw className="h-3.5 w-3.5" />}>
              Refresh
            </Button>
            {unreadTotal > 0 && (
              <Button size="sm" onClick={handleMarkAllRead} icon={<CheckCheck className="h-4 w-4" />}>
                Mark All Read
              </Button>
            )}
          </div>
        }
      >
        <div className="space-y-5">
          {/* Top View Switch */}
          <div className="glass-surface-subtle inline-flex rounded-2xl p-1">
            <button
              type="button"
              onClick={() => setSection('inbox')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
                section === 'inbox' ? 'bg-teal-600 text-white' : 'text-slate-600'
              }`}
            >
              <Bell className="h-4 w-4" />
              Inbox ({unreadTotal})
            </button>
            <button
              type="button"
              onClick={() => setSection('health')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
                section === 'health' ? 'bg-teal-600 text-white' : 'text-slate-600'
              }`}
            >
              <Sliders className="h-4 w-4" />
              Preferences &amp; Diagnostics
            </button>
          </div>

          {section === 'inbox' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {TABS.map((t) => {
                  const count = t.id === 'all' ? unreadTotal : byType[t.id] || 0;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setFilterType(t.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition ${
                        filterType === t.id
                          ? 'bg-teal-600 text-white shadow-xs'
                          : 'glass-surface-subtle text-slate-600 hover:bg-card'
                      }`}
                    >
                      <span>{t.label}</span>
                      {count > 0 && (
                        <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-xs font-medium text-white">
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {loading ? (
                <ListSkeleton rows={5} />
              ) : items.length === 0 ? (
                <EmptyState
                  icon={<Bell className="h-6 w-6" />}
                  title="All caught up"
                  description="No notifications found in this category."
                />
              ) : (
                <div className="space-y-3">
                  {items.map((item) => (
                    <GlassCard
                      key={item.id}
                      interactive
                      padding="sm"
                      variant={
                        item.severity === 'critical'
                          ? 'rose'
                          : !item.read
                            ? 'mint'
                            : 'default'
                      }
                      onClick={() => handleOpenItem(item)}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {!item.read && <span className="h-2.5 w-2.5 rounded-full bg-teal-600" />}
                            <h3 className="text-sm font-bold text-slate-800">{item.title}</h3>
                            <Badge tone={item.severity === 'critical' ? 'rose' : 'slate'}>
                              {item.type.replace('_', ' ')}
                            </Badge>
                          </div>
                          <p className="text-xs leading-relaxed text-slate-600">{item.body}</p>
                        </div>
                        <span className="shrink-0 text-xs text-slate-400">
                          {new Date(item.created_at).toLocaleString()}
                        </span>
                      </div>
                    </GlassCard>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <GlassCard variant="mint" className="space-y-4 lg:col-span-5">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-teal-700" />
                  <h2 className="text-base font-bold text-slate-800">Notification Health</h2>
                </div>
                <div className="glass-surface-subtle flex items-center justify-between rounded-2xl p-3.5 text-sm">
                  <span className="font-medium text-slate-700">Browser Permission</span>
                  <Badge tone={browserPerm === 'granted' ? 'emerald' : 'amber'}>
                    {browserPerm}
                  </Badge>
                </div>
                <div className="flex flex-col gap-2.5">
                  <Button
                    variant="secondary"
                    onClick={handleTestBrowserNotif}
                    icon={<BellRing className="h-4 w-4" />}
                  >
                    Test Browser Alert
                  </Button>
                  <Button
                    onClick={handleTestServerPush}
                    loading={testingPush}
                    icon={<Send className="h-4 w-4" />}
                  >
                    Send Test Backend Push
                  </Button>
                </div>
              </GlassCard>

              <GlassCard className="space-y-4 lg:col-span-7">
                <h2 className="text-base font-bold text-slate-800">Alert Category Preferences</h2>
                {prefs ? (
                  <div className="space-y-3">
                    {(
                      [
                        ['medicine_reminders', 'Medicine Reminders'],
                        ['doctor_messages', 'Doctor Messages'],
                        ['ai_warnings', 'AI Insights & Warnings'],
                        ['emergency_alerts', 'Emergency Alerts'],
                        ['caretaker_alerts', 'Caretaker Updates'],
                        ['daily_summary', 'Daily Summary'],
                        ['critical_only_mode', 'Critical Medicines Only'],
                        ['vibration', 'Vibration'],
                      ] as const
                    ).map(([key, label]) => (
                      <label
                        key={key}
                        className="glass-surface-subtle flex cursor-pointer items-center justify-between rounded-2xl px-4 py-3 text-sm font-medium text-slate-700"
                      >
                        <span>{label}</span>
                        <input
                          type="checkbox"
                          checked={Boolean(prefs[key])}
                          onChange={(e) => setPrefs({ ...prefs, [key]: e.target.checked })}
                          className="h-4 w-4 accent-teal-600"
                        />
                      </label>
                    ))}

                    <div className="grid grid-cols-2 gap-3 pt-1">
                        <Input
                          label="Quiet Start"
                          type="time"
                          value={prefs.silent_hours_start || '22:00'}
                          onChange={(e) =>
                            setPrefs({ ...prefs, silent_hours_start: e.target.value })
                          }
                        />
                        <Input
                          label="Quiet End"
                          type="time"
                          value={prefs.silent_hours_end || '07:00'}
                          onChange={(e) =>
                            setPrefs({ ...prefs, silent_hours_end: e.target.value })
                          }
                        />
                    </div>

                    <Button onClick={handleSavePrefs} loading={savingPrefs} className="w-full">
                      Save Preferences
                    </Button>
                  </div>
                ) : (
                  <p className="text-sm text-slate-400">Loading preferences…</p>
                )}
              </GlassCard>
            </div>
          )}
        </div>
      </AppShell>
    </RequireRole>
  );
}
