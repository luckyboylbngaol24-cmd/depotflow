import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import React, { createContext, useCallback, useContext, useState } from 'react';
import { cn } from '../lib/cn';
import { generateUUID } from '../lib/crypto';

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  showToast: (message: string, variant?: ToastVariant) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, variant: ToastVariant = 'success') => {
      const id = generateUUID();
      setToasts((prev) => [...prev.slice(-2), { id, message, variant }]);
      window.setTimeout(() => removeToast(id), 3600);
    },
    [removeToast],
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-3 z-50 mx-auto flex max-w-md flex-col gap-2 px-4 safe-top"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              'animate-toast ios-glass pointer-events-auto flex items-center gap-3 rounded-2xl border px-4 py-3 text-[13px] font-semibold shadow-lg',
              t.variant === 'success' &&
                'border-emerald-500/25 text-emerald-800 dark:border-emerald-400/25 dark:text-emerald-300',
              t.variant === 'error' &&
                'border-rose-500/25 text-rose-800 dark:border-rose-400/25 dark:text-rose-300',
              t.variant === 'warning' &&
                'border-amber-500/25 text-amber-800 dark:border-amber-400/25 dark:text-amber-300',
              t.variant === 'info' &&
                'border-indigo-500/25 text-indigo-800 dark:border-indigo-400/25 dark:text-indigo-300',
            )}
          >
            {t.variant === 'success' && <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />}
            {t.variant === 'error' && <AlertCircle className="h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />}
            {t.variant === 'warning' && <AlertCircle className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />}
            {t.variant === 'info' && <Info className="h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-400" />}
            <span className="flex-1 leading-snug">{t.message}</span>
            <button
              type="button"
              onClick={() => removeToast(t.id)}
              className="rounded-full p-1 opacity-60 hover:opacity-100"
              aria-label="Tutup notifikasi"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast harus digunakan di dalam ToastProvider');
  return ctx;
}
