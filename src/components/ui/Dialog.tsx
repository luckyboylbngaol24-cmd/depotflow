import { X } from 'lucide-react';
import React, { useEffect } from 'react';
import { Button } from './Button';

export const Dialog: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, children }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="ios-card animate-sheet-up max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-[26px] p-5 safe-bottom sm:rounded-[24px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-slate-300 dark:bg-white/20 sm:hidden" />
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h3 className="text-[17px] font-bold tracking-tight text-slate-900 dark:text-white">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-slate-500 dark:text-[#98989D]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-black/[0.06] text-slate-500 hover:bg-black/[0.1] dark:bg-white/[0.1] dark:text-[#AEAEB2]"
            aria-label="Tutup dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

export const ConfirmDialog: React.FC<{
  open: boolean;
  onClose: () => void;
  onConfirm: (reason?: string) => void | Promise<void>;
  title: string;
  description: string;
  confirmLabel?: string;
  variant?: 'primary' | 'danger';
  requireReason?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  loading?: boolean;
}> = ({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Konfirmasi',
  variant = 'primary',
  requireReason = false,
  reasonLabel = 'Alasan / Catatan',
  reasonPlaceholder = 'Tulis alasan...',
  loading = false,
}) => {
  const [reason, setReason] = React.useState('');
  const [err, setErr] = React.useState('');

  useEffect(() => {
    if (open) {
      setReason('');
      setErr('');
    }
  }, [open]);

  const handleConfirm = async () => {
    if (requireReason && reason.trim().length < 3) {
      setErr('Alasan wajib diisi (minimal 3 karakter).');
      return;
    }
    await onConfirm(reason.trim() || undefined);
  };

  return (
    <Dialog open={open} onClose={onClose} title={title}>
      <p className="text-sm leading-relaxed text-slate-600 dark:text-[#AEAEB2]">{description}</p>
      {requireReason && (
        <div className="mt-4 space-y-1.5">
          <label className="block text-xs font-semibold text-slate-600 dark:text-[#AEAEB2]">
            {reasonLabel} <span className="text-rose-500">*</span>
          </label>
          <textarea
            rows={3}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setErr('');
            }}
            placeholder={reasonPlaceholder}
            className="w-full rounded-[14px] border border-black/[0.08] bg-[#F2F2F7]/75 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-white/[0.1] dark:bg-[#2C2C2E] dark:text-white"
          />
          {err && <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{err}</p>}
        </div>
      )}
      <div className="mt-5 flex gap-2.5">
        <Button variant="outline" fullWidth onClick={onClose} disabled={loading}>
          Batal
        </Button>
        <Button variant={variant} fullWidth onClick={handleConfirm} loading={loading}>
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
};
