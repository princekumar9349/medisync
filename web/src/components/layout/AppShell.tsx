'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Camera,
  ClipboardList,
  Eye,
  FilePlus2,
  FileText,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Pill,
  RefreshCw,
  ShieldAlert,
  Stethoscope,
  Thermometer,
  User,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { useRealtime } from '@/context/RealtimeContext';
import { useToast } from '@/context/ToastContext';
import { apiGetUnreadNotificationCount } from '@/lib/api';
import { flushSyncQueue, getPendingSyncCount } from '@/lib/offlineQueue';
import { Badge } from '@/components/ui/Badge';
import { VoiceAssistant } from './VoiceAssistant';
import { ThemeSwitch } from '@/components/ui/ThemeSwitch';

interface NavItem {
  label: string;
  href: string;
  icon: React.ReactNode;
  badge?: number;
  tone?: 'default' | 'danger';
}

export function AppShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { user, logout } = useAuth();
  const { isElderlyMode, isHighContrast, toggleElderlyMode, toggleHighContrast } = useTheme();
  const { unread: chatUnread, connected: wsConnected } = useRealtime();
  const { confirm, showToast } = useToast();
  const pathname = usePathname();
  const router = useRouter();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifUnread, setNotifUnread] = useState(0);
  const [isOnline, setIsOnline] = useState(true);
  const [pendingSync, setPendingSync] = useState(0);

  const role = user?.role || 'patient';

  useEffect(() => {
    Promise.resolve().then(() => {
      setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
      setPendingSync(getPendingSyncCount());
    });

    const handleOnline = async () => {
      setIsOnline(true);
      const result = await flushSyncQueue();
      setPendingSync(result.remaining);
      if (result.processed > 0) {
        showToast(`Synced ${result.processed} offline dose action(s).`, 'success');
      }
    };
    const handleOffline = () => setIsOnline(false);
    const handleQueueUpdate = () => setPendingSync(getPendingSyncCount());

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('medisync:sync-queue-updated', handleQueueUpdate);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('medisync:sync-queue-updated', handleQueueUpdate);
    };
  }, [showToast]);

  useEffect(() => {
    if (!user || role === 'caretaker') return undefined;
    let active = true;
    const loadNotifCount = () => {
      apiGetUnreadNotificationCount()
        .then((d) => {
          if (active) setNotifUnread(d.unread || 0);
        })
        .catch(() => {});
    };
    loadNotifCount();
    const timer = setInterval(loadNotifCount, 45000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [user, role, pathname]);

  const patientNav: NavItem[] = [
    { label: 'Dashboard', href: '/patient', icon: <LayoutDashboard className="h-4 w-4" /> },
    { label: 'Pillbox', href: '/patient/pillbox', icon: <Pill className="h-4 w-4" /> },
    { label: 'Scan Prescription', href: '/patient/scan', icon: <Camera className="h-4 w-4" /> },
    {
      label: 'AI & Doctor Chat',
      href: '/patient/chat',
      icon: <MessageSquare className="h-4 w-4" />,
      badge: chatUnread,
    },
    { label: 'My Doctor', href: '/patient/doctor', icon: <Stethoscope className="h-4 w-4" /> },
    { label: 'Prescriptions', href: '/patient/prescriptions', icon: <FileText className="h-4 w-4" /> },
    { label: 'Health Insights', href: '/patient/analytics', icon: <BarChart3 className="h-4 w-4" /> },
    { label: 'Report Symptom', href: '/patient/symptoms', icon: <Thermometer className="h-4 w-4" /> },
    {
      label: 'Notifications',
      href: '/patient/notifications',
      icon: <Bell className="h-4 w-4" />,
      badge: notifUnread,
    },
    {
      label: 'Emergency SOS',
      href: '/patient/emergency',
      icon: <ShieldAlert className="h-4 w-4" />,
      tone: 'danger',
    },
    { label: 'Profile & Settings', href: '/patient/profile', icon: <User className="h-4 w-4" /> },
  ];

  const doctorNav: NavItem[] = [
    { label: 'Dashboard', href: '/doctor', icon: <LayoutDashboard className="h-4 w-4" /> },
    { label: 'My Patients', href: '/doctor/patients', icon: <Users className="h-4 w-4" /> },
    {
      label: 'Patient Inbox',
      href: '/doctor/inbox',
      icon: <Inbox className="h-4 w-4" />,
      badge: chatUnread,
    },
    { label: 'Prescribe Hub', href: '/doctor/prescribe', icon: <FilePlus2 className="h-4 w-4" /> },
    { label: 'All Prescriptions', href: '/doctor/prescriptions', icon: <ClipboardList className="h-4 w-4" /> },
    {
      label: 'Alerts & Broadcast',
      href: '/doctor/alerts',
      icon: <Bell className="h-4 w-4" />,
      badge: notifUnread,
    },
    { label: 'Letterhead & Sig', href: '/doctor/prescribe/template', icon: <FileText className="h-4 w-4" /> },
    { label: 'Saved Medicines', href: '/doctor/prescribe/medicines', icon: <Pill className="h-4 w-4" /> },
    { label: 'Doctor Profile', href: '/doctor/profile', icon: <Stethoscope className="h-4 w-4" /> },
  ];

  const caretakerNav: NavItem[] = [
    { label: 'Caregiver Overview', href: '/caretaker', icon: <Eye className="h-4 w-4" /> },
    { label: 'Patient Prescriptions', href: '/caretaker/prescriptions', icon: <FileText className="h-4 w-4" /> },
  ];

  const navItems = role === 'doctor' ? doctorNav : role === 'caretaker' ? caretakerNav : patientNav;

  const isNavActive = (href: string) => {
    if (href === '/patient' || href === '/doctor' || href === '/caretaker') {
      return pathname === href;
    }
    if (href === '/doctor/prescribe') {
      return pathname === '/doctor/prescribe' || pathname === '/doctor/prescribe/new';
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const handleLogout = async () => {
    const ok = await confirm({
      title: 'Sign out of MediSync?',
      message: 'You can sign back in at any time using your credentials.',
      confirmLabel: 'Sign Out',
      tone: 'danger',
    });
    if (ok) {
      logout();
      router.replace('/login');
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        {/* Brand */}
        <Link
          href={role === 'doctor' ? '/doctor' : role === 'caretaker' ? '/caretaker' : '/patient'}
          onClick={() => setMobileMenuOpen(false)}
          className="flex items-center gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-slate-100"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-teal-100 shadow-2xs">
            <img src="/logo.png" alt="MediSync" className="h-full w-full object-cover" />
          </div>
          <div className="min-w-0">
            <p className="text-base font-bold tracking-tight text-slate-800">MediSync</p>
            <div className="mt-0.5 flex items-center gap-1.5">
              <Badge
                tone={role === 'doctor' ? 'blue' : role === 'caretaker' ? 'peach' : 'mint'}
              >
                {role === 'doctor' ? 'Doctor Portal' : role === 'caretaker' ? 'Caregiver View' : 'Patient Care'}
              </Badge>
            </div>
          </div>
        </Link>

        {/* Nav Links */}
        <nav className="space-y-1" aria-label="Primary navigation">
          {navItems.map((item) => {
            const active = isNavActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex min-h-[42px] items-center justify-between gap-2.5 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
                  active
                    ? item.tone === 'danger'
                      ? 'border border-rose-200 bg-amber-100 font-semibold text-rose-700'
                      : 'border border-violet-200 bg-violet-100 font-semibold text-slate-800'
                    : item.tone === 'danger'
                      ? 'text-rose-700 hover:bg-amber-100/70'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-800'
                }`}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span
                    className={`shrink-0 ${
                      active
                        ? item.tone === 'danger'
                          ? 'text-rose-700'
                          : 'text-teal-600'
                        : ''
                    }`}
                  >
                    {item.icon}
                  </span>
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge ? (
                  <span className="rounded-full bg-teal-500 px-2 py-0.5 text-xs font-semibold text-white">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Accessibility + Account Footer */}
      <div className="space-y-3 border-t border-slate-200 pt-4">
        <div className="glass-surface-subtle space-y-2.5 rounded-xl p-3.5">
          <p className="text-xs font-semibold text-slate-800">Display Comfort</p>
          <ThemeSwitch />
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500">Elderly Mode</span>
            <button
              type="button"
              onClick={toggleElderlyMode}
              aria-pressed={isElderlyMode}
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors ${
                isElderlyMode
                  ? 'bg-teal-500 text-white'
                  : 'border border-slate-200 bg-card text-slate-500'
              }`}
            >
              {isElderlyMode ? 'On' : 'Off'}
            </button>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500">High Contrast</span>
            <button
              type="button"
              onClick={toggleHighContrast}
              aria-pressed={isHighContrast}
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors ${
                isHighContrast
                  ? 'bg-teal-500 text-white'
                  : 'border border-slate-200 bg-card text-slate-500'
              }`}
            >
              {isHighContrast ? 'On' : 'Off'}
            </button>
          </div>
        </div>

        <div className="glass-surface-subtle flex items-center justify-between gap-2 rounded-xl p-3.5">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-800">{user?.name || 'User'}</p>
            <p className="truncate font-mono text-xs text-slate-500">
              {user?.linked_patient_id || user?.patient_id || user?.email}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-xl p-2 text-slate-500 transition-colors hover:bg-amber-100 hover:text-rose-700"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen">
      {/* Desktop Sidebar */}
      <aside className="hidden w-72 shrink-0 p-4 lg:block">
        <div className="glass-surface-strong sticky top-4 h-[calc(100vh-2rem)] overflow-y-auto rounded-2xl">
          {sidebarContent}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-slate-800/25 backdrop-blur-[4px] lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <aside className="glass-surface-strong relative h-full w-72 max-w-[85vw] overflow-y-auto rounded-r-2xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-4 right-4 rounded-xl p-1.5 text-slate-500 hover:bg-slate-100"
              aria-label="Close navigation menu"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Offline / Sync Status Banner */}
        {(!isOnline || pendingSync > 0) && (
          <div
            className={`mx-4 mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium sm:mx-6 lg:mx-8 ${
              !isOnline
                ? 'border-rose-200 bg-amber-100 text-rose-700'
                : 'border-amber-200 bg-amber-100 text-amber-800'
            }`}
          >
            <span className="flex items-center gap-2">
              {!isOnline ? <WifiOff className="h-4 w-4" /> : <RefreshCw className="h-4 w-4 animate-spin" />}
              {!isOnline
                ? `You are offline. Dose actions will be queued locally (${pendingSync} pending).`
                : `Syncing ${pendingSync} queued offline dose action(s)…`}
            </span>
            {isOnline && pendingSync > 0 && (
              <button
                type="button"
                onClick={() => flushSyncQueue().then((r) => setPendingSync(r.remaining))}
                className="font-semibold underline"
              >
                Retry now
              </button>
            )}
          </div>
        )}

        {/* Caretaker Read-Only Banner */}
        {role === 'caretaker' && (
          <div className="mx-4 mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-100 px-4 py-2.5 text-xs font-medium text-amber-900 sm:mx-6 lg:mx-8">
            <span className="flex items-center gap-2">
              <Eye className="h-4 w-4 text-amber-700" />
              Caregiver View active for {user?.patient_name || 'Patient'} · Auto-locks after 5 min inactivity
            </span>
            <Badge tone="peach">Read Only</Badge>
          </div>
        )}

        {/* Sticky Top Header */}
        <header className="sticky top-0 z-30 px-4 pt-4 sm:px-6 lg:px-8">
          <div className="glass-surface-strong flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3.5 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="rounded-xl p-2 text-slate-600 transition-colors hover:bg-slate-100 lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-lg font-semibold tracking-tight text-slate-800 sm:text-xl">
                  {title}
                </h1>
                {subtitle && <p className="truncate text-xs text-slate-500 sm:text-sm">{subtitle}</p>}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {role !== 'caretaker' && (
                <span
                  className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-card px-3 py-1 text-xs font-medium text-slate-600 sm:inline-flex"
                  title={wsConnected ? 'Real-time updates connected' : 'Connecting real-time updates'}
                >
                  {wsConnected ? (
                    <Wifi className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Activity className="h-3.5 w-3.5 text-amber-600" />
                  )}
                  {wsConnected ? 'Live' : 'Syncing'}
                </span>
              )}

              {role === 'patient' && (
                <Link
                  href="/patient/emergency"
                  className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-amber-100 px-3 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>SOS</span>
                </Link>
              )}

              {role !== 'caretaker' && (
                <Link
                  href={role === 'doctor' ? '/doctor/alerts' : '/patient/notifications'}
                  className="relative rounded-xl border border-slate-200 bg-card p-2 text-slate-600 transition-colors hover:bg-slate-100"
                  aria-label="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  {notifUnread > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-teal-500 px-1 text-xs font-semibold text-white">
                      {notifUnread > 9 ? '9+' : notifUnread}
                    </span>
                  )}
                </Link>
              )}

              {actions}
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl animate-fade-in">{children}</div>
        </main>
      </div>

      {/* Floating Voice Assistant for Patient */}
      {role === 'patient' && <VoiceAssistant />}
    </div>
  );
}
