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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl safe-bottom sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#202B29]">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-[#5B6B68]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-[#5B6B68] hover:bg-[#F2F6F5]"
            aria-label="Tutup dialog"
          >
            <X className="h-5 w-5" />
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
      <p className="text-sm leading-relaxed text-[#4E5E5B]">{description}</p>
      {requireReason && (
        <div className="mt-4 space-y-1.5">
          <label className="block text-xs font-semibold text-[#3C4B48]">
            {reasonLabel} <span className="text-[#C83A3A]">*</span>
          </label>
          <textarea
            rows={3}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setErr('');
            }}
            placeholder={reasonPlaceholder}
            className="w-full rounded-xl border border-[#D5E0DD] bg-white px-3.5 py-2.5 text-sm text-[#202B29] focus:border-[#176B61] focus:outline-none focus:ring-2 focus:ring-[#DDF2ED]"
          />
          {err && <p className="text-xs font-medium text-[#C83A3A]">{err}</p>}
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
