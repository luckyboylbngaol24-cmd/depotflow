import { CloudCheck, CloudOff, CloudUpload, RefreshCw, AlertTriangle } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../lib/cn';
import { useSync } from '../sync/SyncContext';

export const SyncStatusPill: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isOnline, isSyncing, cloudConfigured, pendingCount, failedCount } = useSync();

  let label = 'Tersinkron';
  let tone = 'bg-[#DDF2ED] text-[#176B61] border-[#BBE4DB]';
  let Icon = CloudCheck;

  if (!isOnline) {
    Icon = CloudOff;
    tone = 'bg-amber-50 text-amber-800 border-amber-200';
    label = pendingCount > 0 ? `Offline · ${pendingCount}` : 'Offline';
  } else if (isSyncing) {
    Icon = RefreshCw;
    tone = 'bg-[#DDF2ED] text-[#176B61] border-[#BBE4DB]';
    label = 'Menyinkronkan...';
  } else if (failedCount > 0) {
    Icon = AlertTriangle;
    tone = 'bg-red-50 text-[#C83A3A] border-red-200';
    label = `Gagal (${failedCount})`;
  } else if (!cloudConfigured) {
    Icon = CloudUpload;
    tone = 'bg-[#EEF3F2] text-[#4E5E5B] border-[#D5E0DD]';
    label = pendingCount > 0 ? `Lokal · ${pendingCount}` : 'Mode Lokal';
  } else if (pendingCount > 0) {
    Icon = CloudUpload;
    tone = 'bg-amber-50 text-amber-800 border-amber-200';
    label = `Antrean (${pendingCount})`;
  }

  return (
    <Link
      to="/backup-sync"
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-opacity hover:opacity-85',
        tone,
      )}
      title="Status sinkronisasi & backup"
    >
      <Icon className={cn('h-3.5 w-3.5 shrink-0', isSyncing && 'animate-spin')} />
      {!compact && <span className="truncate max-w-[128px]">{label}</span>}
    </Link>
  );
};
