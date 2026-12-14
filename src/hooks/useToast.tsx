import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import React, { createContext, useCallback, useContext, useState } from 'react';
import { generateUUID } from '../lib/crypto';
import { cn } from '../lib/cn';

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
              'pointer-events-auto flex items-center gap-3 rounded-2xl border px-4 py-3 text-sm font-medium shadow-lg backdrop-blur-sm transition-all',
              t.variant === 'success' && 'border-emerald-200 bg-emerald-50/95 text-emerald-900',
              t.variant === 'error' && 'border-red-200 bg-red-50/95 text-red-900',
              t.variant === 'warning' && 'border-amber-200 bg-amber-50/95 text-amber-900',
              t.variant === 'info' && 'border-[#B9E2DC] bg-[#F2FBF9]/95 text-[#176B61]',
            )}
          >
            {t.variant === 'success' && <CheckCircle2 className="h-5 w-5 shrink-0 text-[#168A5B]" />}
            {t.variant === 'error' && <AlertCircle className="h-5 w-5 shrink-0 text-[#C83A3A]" />}
            {t.variant === 'warning' && <AlertCircle className="h-5 w-5 shrink-0 text-[#C97A12]" />}
            {t.variant === 'info' && <Info className="h-5 w-5 shrink-0 text-[#176B61]" />}
            <span className="flex-1 leading-snug">{t.message}</span>
            <button
              type="button"
              onClick={() => removeToast(t.id)}
              className="rounded-lg p-1 opacity-60 hover:opacity-100"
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
