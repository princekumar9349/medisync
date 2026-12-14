'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, MessageCircle, X } from 'lucide-react';
import { apiGetChatUnread, getToken, WS_BASE } from '@/lib/api';
import { useAuth } from './AuthContext';

export interface RealtimeEvent {
  type: 'ready' | 'resync' | 'chat';
  from?: 'doctor' | 'user';
  patient_id?: string;
  patient_name?: string;
  title?: string;
  preview?: string;
  urgent?: boolean;
  at?: string;
}

interface RealtimeContextValue {
  unread: number;
  connected: boolean;
  subscribe: (listener: (event: RealtimeEvent) => void) => () => void;
  setOpenThread: (id: string | null) => void;
  refreshUnread: () => void;
}

const RealtimeContext = createContext<RealtimeContextValue>({
  unread: 0,
  connected: false,
  subscribe: () => () => {},
  setOpenThread: () => {},
  refreshUnread: () => {},
});

const SOCKET_URL = `${WS_BASE}/ws/events`;

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const { isLoggedIn, user } = useAuth();
  const router = useRouter();
  const role = user?.role;
  const enabled = isLoggedIn && role !== 'caretaker';

  const [unread, setUnread] = useState(0);
  const [connected, setConnected] = useState(false);
  const [banner, setBanner] = useState<RealtimeEvent | null>(null);
  const listenersRef = useRef(new Set<(event: RealtimeEvent) => void>());
  const openThreadRef = useRef<string | null>(null);
  const roleRef = useRef(role);

  useEffect(() => {
    roleRef.current = role;
  }, [role]);

  const refreshUnread = useCallback(() => {
    if (!enabled) return;
    apiGetChatUnread()
      .then((d) => setUnread(d.unread || 0))
      .catch(() => {});
  }, [enabled]);

  const subscribe = useCallback((listener: (event: RealtimeEvent) => void) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const setOpenThread = useCallback((id: string | null) => {
    openThreadRef.current = id;
    if (id) setBanner(null);
  }, []);

  useEffect(() => {
    if (!enabled) {
      Promise.resolve().then(() => {
        setUnread(0);
        setConnected(false);
        setBanner(null);
      });
      return undefined;
    }

    let socket: WebSocket | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let delay = 1000;
    let stopped = false;

    const emit = (event: RealtimeEvent) => {
      listenersRef.current.forEach((l) => l(event));
    };

    const onEvent = (event: RealtimeEvent) => {
      if (event.type === 'ready') {
        delay = 1000;
        setConnected(true);
        refreshUnread();
        emit({ type: 'resync' });
        return;
      }
      if (event.type !== 'chat') return;
      emit(event);
      const isMine = (roleRef.current === 'doctor') === (event.from === 'doctor');
      const threadTarget = roleRef.current === 'doctor' ? event.patient_id : 'me';
      const isVisible = openThreadRef.current === threadTarget;
      if (!isMine && !isVisible) {
        setBanner(event);
      }
      setTimeout(refreshUnread, isVisible ? 1200 : 0);
    };

    const connect = () => {
      if (retryTimer) clearTimeout(retryTimer);
      if (stopped || typeof document === 'undefined' || document.visibilityState === 'hidden') return;
      const token = getToken();
      if (!token) return;

      try {
        const ws = new WebSocket(SOCKET_URL);
        socket = ws;
        ws.onopen = () => {
          ws.send(JSON.stringify({ token }));
          if (pingTimer) clearInterval(pingTimer);
          pingTimer = setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) ws.send('ping');
          }, 25000);
        };
        ws.onmessage = (msg) => {
          try {
            const data = JSON.parse(String(msg.data)) as RealtimeEvent;
            onEvent(data);
          } catch {
            // ignore pong/malformed
          }
        };
        ws.onclose = () => {
          setConnected(false);
          if (socket !== ws || stopped) return;
          if (pingTimer) clearInterval(pingTimer);
          retryTimer = setTimeout(connect, delay);
          delay = Math.min(delay * 2, 30000);
        };
      } catch {
        retryTimer = setTimeout(connect, delay);
        delay = Math.min(delay * 2, 30000);
      }
    };

    const disconnect = () => {
      if (retryTimer) clearTimeout(retryTimer);
      if (pingTimer) clearInterval(pingTimer);
      setConnected(false);
      const ws = socket;
      socket = null;
      ws?.close();
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        delay = 1000;
        disconnect();
        connect();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    connect();

    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      disconnect();
    };
  }, [enabled, user?.user_id, refreshUnread]);

  useEffect(() => {
    if (!banner) return undefined;
    const t = setTimeout(() => setBanner(null), banner.urgent ? 10000 : 5000);
    return () => clearTimeout(t);
  }, [banner]);

  const handleOpenBanner = () => {
    if (!banner) return;
    const evt = banner;
    setBanner(null);
    if (role === 'doctor') {
      router.push(`/doctor/inbox${evt.patient_id ? `?patientId=${encodeURIComponent(evt.patient_id)}` : ''}`);
    } else {
      router.push('/patient/chat?tab=doctor');
    }
  };

  return (
    <RealtimeContext.Provider value={{ unread, connected, subscribe, setOpenThread, refreshUnread }}>
      {children}

      {banner && (
        <div className="fixed bottom-5 right-5 z-50 w-full max-w-sm px-4 sm:px-0 animate-fade-in">
          <div
            role="alert"
            className={`flex items-start gap-3 rounded-2xl border p-4 shadow-lg backdrop-blur-[10px] ${
              banner.urgent
                ? 'border-rose-200 bg-amber-100/95 text-rose-900'
                : 'glass-surface-strong text-slate-800'
            }`}
          >
            <button
              type="button"
              onClick={handleOpenBanner}
              className="flex flex-1 items-start gap-3 text-left"
            >
              {banner.urgent ? (
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
              ) : (
                <MessageCircle className="mt-0.5 h-5 w-5 shrink-0 text-teal-600" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{banner.title || 'New Message'}</p>
                <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{banner.preview}</p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              aria-label="Close message alert"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </RealtimeContext.Provider>
  );
}

export const useRealtime = () => useContext(RealtimeContext);

export function useLiveThread(threadId: string | null, reload: () => void) {
  const { subscribe, setOpenThread, refreshUnread, connected } = useRealtime();
  const reloadRef = useRef(reload);

  useEffect(() => {
    reloadRef.current = reload;
  }, [reload]);

  useEffect(() => {
    if (!threadId) return undefined;
    setOpenThread(threadId);
    const unsub = subscribe((event) => {
      if (event.type === 'resync' || threadId === 'me' || event.patient_id === threadId) {
        reloadRef.current();
      }
    });
    const timer = setTimeout(refreshUnread, 1500);
    return () => {
      clearTimeout(timer);
      unsub();
      setOpenThread(null);
    };
  }, [threadId, subscribe, setOpenThread, refreshUnread]);

  // Without the live connection, check for new messages on a timer
  useEffect(() => {
    if (!threadId || connected) return undefined;
    const poll = setInterval(() => {
      if (document.visibilityState === 'visible') reloadRef.current();
    }, 8000);
    return () => clearInterval(poll);
  }, [threadId, connected]);
}
