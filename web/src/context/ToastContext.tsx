'use client';

import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

export type ToastType = 'success' | 'warning' | 'error' | 'info';

interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
}

interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger' | 'warning';
}

interface ToastContextValue {
  showToast: (message: string, type?: ToastType) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TOAST_STYLES: Record<ToastType, { bg: string; icon: React.ReactNode }> = {
  success: {
    bg: 'border-[#CEE0D3] bg-[#E7F1EA]/95 text-[#213A2C]',
    icon: <CheckCircle2 className="h-4 w-4 shrink-0 text-[#3E6950]" />,
  },
  warning: {
    bg: 'border-[#E5D9C4] bg-[#F7F2E9]/95 text-[#48351F]',
    icon: <AlertTriangle className="h-4 w-4 shrink-0 text-[#856338]" />,
  },
  error: {
    bg: 'border-[#E7C9CE] bg-[#F8ECEE]/95 text-[#4D2128]',
    icon: <XCircle className="h-4 w-4 shrink-0 text-[#8C3F4A]" />,
  },
  info: {
    bg: 'border-[#CFDCEF] bg-[#E5EDF8]/95 text-[#293248]',
    icon: <Info className="h-4 w-4 shrink-0 text-[#6374A6]" />,
  },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmOptions | null>(null);
  const confirmResolverRef = useRef<((value: boolean) => void) | null>(null);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastType = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
      setTimeout(() => removeToast(id), 4000);
    },
    [removeToast],
  );

  const confirm = useCallback((options: ConfirmOptions) => {
    setConfirmState(options);
    return new Promise<boolean>((resolve) => {
      confirmResolverRef.current = resolve;
    });
  }, []);

  const resolveConfirm = (result: boolean) => {
    confirmResolverRef.current?.(result);
    confirmResolverRef.current = null;
    setConfirmState(null);
  };

  return (
    <ToastContext.Provider value={{ showToast, confirm }}>
      {children}

      {/* Floating Toast Stack */}
      <div
        className="pointer-events-none fixed top-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
        aria-live="polite"
      >
        {toasts.map((toast) => {
          const style = TOAST_STYLES[toast.type];
          return (
            <div
              key={toast.id}
              role="alert"
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 shadow-md backdrop-blur-[8px] transition-all animate-fade-in ${style.bg}`}
            >
              <span className="mt-0.5">{style.icon}</span>
              <p className="flex-1 text-sm font-medium leading-snug">{toast.message}</p>
              <button
                type="button"
                onClick={() => removeToast(toast.id)}
                className="rounded-lg p-0.5 opacity-60 transition-opacity hover:opacity-100"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Confirmation Dialog */}
      {confirmState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#293248]/25 p-4 backdrop-blur-[4px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
        >
          <div className="glass-surface-strong w-full max-w-md rounded-2xl p-6 animate-fade-in">
            <h3 id="confirm-dialog-title" className="text-lg font-semibold text-[#293248]">
              {confirmState.title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#727B8D]">{confirmState.message}</p>
            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => resolveConfirm(false)}
                className="rounded-xl border border-[#E6E9F0] bg-[#FCFDFF] px-4 py-2 text-sm font-medium text-[#293248] transition-colors hover:bg-[#F0F2F8]"
              >
                {confirmState.cancelLabel || 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => resolveConfirm(true)}
                className={`rounded-xl px-4 py-2 text-sm font-semibold text-white transition-colors ${
                  confirmState.tone === 'danger'
                    ? 'bg-[#A84D58] hover:bg-[#913F49]'
                    : confirmState.tone === 'warning'
                      ? 'bg-[#99764A] hover:bg-[#7D5F39]'
                      : 'bg-[#7889B9] hover:bg-[#6374A6]'
                }`}
              >
                {confirmState.confirmLabel || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
